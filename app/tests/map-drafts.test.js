// Run from repository root: node --test app/tests/map-drafts.test.js
// Edits of a drawn room (engine/scene-commands.js), the drafts they are saved in (engine/map-drafts.js on
// engine/map-draft-files.js), and their addresses on a real server (docs/map-drafts.md).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Scene = require("../engine/scene-model.js");
const { apply, MAX_COMMANDS } = require("../engine/scene-commands.js");
const MapDrafts = require("../engine/map-drafts.js");
const Files = require("../engine/map-draft-files.js");
const { apiFixture } = require("./api-test-kit.js");

const drawn = name => Scene.validateScene(JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "scenes", name + ".json"), "utf8")));
const code = (want, status) => e => { assert.equal(e.code, want, e.stack); if (status) assert.equal(e.status, status); return true; };
const GRID = { columns: 24, rows: 16, feetPerSquare: 5, pixelsPerSquare: 64 };
const wall = (id, y = 1024) => ({ id, kind: "wall", layerId: "structure", a: [1024, y], b: [9216, y] });
const door = (id, parentId) => ({ id, kind: "opening", layerId: "structure", parentId, offsetTicks: 1024, widthTicks: 1024 });
const add = entity => ({ type: "addEntity", entity });

// ----- commands -----
test("every command, taken back, gives the very same drawing", () => {
  const scene = drawn("start-hall"), before = Scene.sceneText(scene), [first] = scene.entities, opening = scene.entities.find(e => e.kind === "opening");
  const batches = {
    add: [add(wall("new-wall")), { type: "addEntity", entity: door("new-door", "new-wall"), index: 0 }],
    change: [{ type: "changeEntity", id: opening.id, set: { locked: true, widthTicks: 1024 } }, { type: "changeEntity", id: opening.id, unset: ["locked"] }],
    move: [{ type: "moveOpening", id: opening.id, offsetTicks: 0 }],
    order: [{ type: "orderEntity", id: first.id, index: scene.entities.length - 1 }],
    removeAll: scene.entities.map(e => ({ type: "removeEntity", id: e.id })),
    layers: [{ type: "addLayer", layer: { id: "roof", order: 90 }, index: 0 }, { type: "changeLayer", id: "roof", set: { locked: true } }, { type: "changeLayer", id: "structure", set: { order: 5 } }],
    layerGone: [{ type: "addLayer", layer: { id: "roof", order: 90 } }, { type: "removeLayer", id: "roof" }],
    room: [{ type: "changeRoom", set: { ambient: "dark", environmentId: "cellar" } }, { type: "changeRoom", unset: ["environmentId"] }],
    packs: [{ type: "setPacks", packRefs: [{ id: "harbor-kit", version: "1.0.0" }] }],
    unlockChangeLock: [{ type: "changeLayer", id: "structure", set: { locked: true } }, { type: "changeLayer", id: "structure", set: { locked: false } }, add(wall("late"))],
  };
  for (const [name, commands] of Object.entries(batches)) {
    const sent = JSON.stringify(commands), done = apply(scene, commands);
    assert.equal(Scene.sceneText(scene), before, name + ": the drawing passed in is not touched");
    assert.equal(JSON.stringify(commands), sent, name + ": nor are the commands");
    const undone = apply(done.scene, done.inverse);
    assert.equal(Scene.sceneText(undone.scene), before, name);
    assert.equal(Scene.sceneText(apply(undone.scene, undone.inverse).scene), Scene.sceneText(done.scene), name + ": and done again");
  }
  assert.deepEqual(apply(scene, batches.move).changedIds, [opening.id, opening.parentId].sort(), "a door's wall changes with it");
});

test("a batch that would leave the drawing wrong is refused whole", () => {
  const scene = drawn("start-hall"), before = Scene.sceneText(scene), withDoor = scene.entities.find(e => e.kind === "opening").parentId;
  const refused = (commands, want) => { assert.throws(() => apply(scene, commands), code(want)); assert.equal(Scene.sceneText(scene), before, want); };
  refused([{ type: "removeEntity", id: withDoor }], "MISSING_LINK");
  refused([add(wall("a")), add(wall("a"))], "DUPLICATE_ID");
  refused([{ type: "removeEntity", id: "nobody" }], "NOT_THERE");
  refused([{ type: "changeEntity", id: withDoor, set: { kind: "light" } }], "BAD_COMMAND");
  refused([{ type: "changeEntity", id: withDoor, set: { colour: "red" } }], "BAD_FIELDS");
  refused([{ type: "changeEntity", id: withDoor, set: { heightFt: 5 }, unset: ["heightFt"] }], "BAD_COMMAND");
  refused([JSON.parse('{"type":"changeEntity","id":"' + withDoor + '","set":{"__proto__":{"x":1}}}')], "BAD_COMMAND");
  refused([{ type: "moveOpening", id: withDoor, offsetTicks: 1 }], "BAD_COMMAND");
  refused([{ type: "changeRoom", set: { grid: GRID } }], "GRID_IN_USE");
  refused([{ type: "changeRoom", set: { entities: [] } }], "BAD_COMMAND");
  refused([{ type: "removeLayer", id: "structure" }], "MISSING_LAYER");
  refused([{ type: "constructor" }], "BAD_COMMAND");
  refused([{ type: "undo" }], "BAD_COMMAND");
  refused([], "BAD_COMMAND");
  refused(Array.from({ length: MAX_COMMANDS + 1 }, (_, i) => add(wall("w" + i))), "BAD_COMMAND");
  const lock = { type: "changeLayer", id: "structure", set: { locked: true } };
  for (const c of [add(wall("a")), { type: "removeEntity", id: withDoor }, { type: "changeEntity", id: withDoor, set: { heightFt: 5 } }, { type: "orderEntity", id: withDoor, index: 0 }]) refused([lock, c], "LAYER_LOCKED");
});

// ----- drafts -----
function drafts(t, { store: change = s => s, ...options } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-drafts-")), warnings = []; t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const f = { root, warnings, time: Date.parse("2027-01-01T00:00:00Z"), gone: new Set() }, warn = m => warnings.push(m);
  // a server started on the folder as it is now
  f.start = () => { f.d = MapDrafts.create({ store: change(Files.create({ root, warn })), now: () => f.time, alive: h => !f.gone.has(h), warn, ...options }); };
  f.start();
  f.project = f.d.createProject("game-a", { operationId: "p1", name: "Harbor" }).id;
  f.board = f.d.createBoard("game-a", f.project, { operationId: "b1", name: "Pier", grid: GRID }).id;
  f.dir = path.join(root, f.project, "drafts", f.board);
  f.get = (holder = "one") => f.d.draft("game-a", f.project, f.board, holder);
  f.run = (operationId, expectedRevision, commands, more = {}, holder = "one") => f.d.run("game-a", f.project, { holder, name: "DM " + holder }, { operationId, expectedRevision, boardId: f.board, commands, ...more });
  return f;
}
const ids = f => f.get().scene.entities.map(e => e.id);

test("two screens cannot overwrite one another", t => {
  const f = drafts(t);
  assert.equal(f.run("a", 0, [add(wall("w1"))]).revision, 1);
  assert.throws(() => f.run("b", 0, [add(wall("w2", 2048))], {}, "two"), e => { assert.equal(e.details.revision, 1); return code("DRAFT_IN_USE", 409)(e); });
  assert.throws(() => f.run("b", 0, [add(wall("w2", 2048))], { takeOver: true }, "two"), e => { assert.equal(e.details.revision, 1); return code("STALE_REVISION", 409)(e); });
  assert.deepEqual(ids(f), ["w1"]);
  assert.equal(f.run("b", 1, [add(wall("w2", 2048))], { takeOver: true }, "two").revision, 2);
  assert.throws(() => f.run("c", 1, [add(wall("w3", 3072))]), code("DRAFT_IN_USE"), "the first screen has lost the board");
  assert.deepEqual(f.get("one").editing, { here: false, name: "DM two" });
  f.time += MapDrafts.LIMITS.leaseMs; // a minute without a change
  assert.equal(f.get().editing, null);
  assert.throws(() => f.run("c", 1, [add(wall("w3", 3072))]), code("STALE_REVISION"));
  assert.equal(f.run("c", 2, [add(wall("w3", 3072))]).revision, 3);
  f.gone.add("one"); // the screen was closed
  assert.equal(f.run("d", 3, [add(wall("w4", 4096))], {}, "two").revision, 4);
});

test("a request sent again after its answer was lost is done once, also after a restart", t => {
  const f = drafts(t), first = f.run("a", 0, [add(wall("w1"))]);
  f.run("b", 1, [add(wall("w2", 2048))]);
  for (const again of [() => {}, f.start]) {
    again();
    const { repeated, ...same } = f.run("a", 0, [{ entity: wall("w1"), type: "addEntity" }], {}, "two"); // a new connection after a reload
    assert.deepEqual([repeated, same], [true, first]);
    assert.throws(() => f.run("a", 2, [add(wall("w9", 4096))]), code("OPERATION_REUSED", 409));
    assert.deepEqual(ids(f), ["w1", "w2"]);
  }
  assert.equal(f.d.createProject("game-a", { operationId: "p1", name: "Harbor" }).id, f.project);
  assert.equal(f.d.createBoard("game-a", f.project, { operationId: "b1", name: "Pier", grid: GRID }).id, f.board);
  assert.throws(() => f.d.createBoard("game-a", f.project, { operationId: "b1", name: "Pier", grid: { ...GRID, rows: 20 } }), code("OPERATION_REUSED"));
  assert.deepEqual(f.d.projects("game-a").map(p => p.boards.length), [1]);
});

test("undo and redo are changes of their own and outlive a restart", t => {
  const f = drafts(t), U = [{ type: "undo" }], R = [{ type: "redo" }];
  assert.throws(() => f.run("u0", 0, U), code("NOTHING_TO_UNDO", 409));
  f.run("a", 0, [add(wall("w1"))]); f.run("b", 1, [add(door("d1", "w1"))]);
  const full = Scene.sceneText(f.get().scene), undone = f.run("u1", 2, U);
  assert.deepEqual([undone.revision, undone.commands, undone.changedIds], [3, [{ type: "removeEntity", id: "d1" }], ["d1", "w1"]]);
  f.start(); f.run("u2", 3, U); f.start();
  assert.deepEqual([ids(f), f.get().canUndo, f.get().canRedo], [[], false, true]);
  f.run("r1", 4, R); f.start(); f.run("r2", 5, R);
  assert.equal(Scene.sceneText(f.get().scene), full);
  assert.throws(() => f.run("r3", 6, R), code("NOTHING_TO_REDO"));
  f.run("u3", 6, U); f.run("c", 7, [add(wall("w2", 2048))]);
  assert.equal(f.get().canRedo, false, "a new change ends what could be redone");
  assert.throws(() => f.run("x", 8, [...U, ...U]), code("BAD_COMMAND"));
});

test("many changes: whole copies are written, two are kept, and nothing is lost", t => {
  const f = drafts(t), n = MapDrafts.LIMITS.edits * 3 + 5;
  for (let i = 0; i < n; i++) f.run("o" + i, i, i ? [{ type: "changeEntity", id: "w1", set: { heightFt: i } }] : [add(wall("w1"))]);
  const e = MapDrafts.LIMITS.edits;
  assert.deepEqual(fs.readdirSync(f.dir).sort(), [e * 2 + ".json", e * 2 + ".jsonl", e * 3 + ".json", e * 3 + ".jsonl"].sort());
  f.start();
  assert.deepEqual([f.get().revision, f.get().scene.entities[0].heightFt], [n, n - 1]);
  let undone = 0;
  try { for (;;) { f.run("u" + undone, n + undone, [{ type: "undo" }]); undone++; } } catch (e) { code("NOTHING_TO_UNDO")(e); }
  assert.equal(undone, MapDrafts.LIMITS.undo);
});

test("after a crash: a line cut short is dropped, a bad copy is passed over, a gap is refused and left alone", t => {
  const f = drafts(t), e = MapDrafts.LIMITS.edits;
  f.run("o0", 0, [add(wall("w1"))]);
  const file = path.join(f.dir, "0.jsonl"), whole = fs.readFileSync(file, "utf8");
  fs.appendFileSync(file, '{"revision":2,"operationId":"cut","kind":"ed'); f.start();
  assert.equal(f.get().revision, 1); assert.equal(fs.readFileSync(file, "utf8"), whole);
  for (let i = 1; i < e + 3; i++) f.run("o" + i, i, [{ type: "changeEntity", id: "w1", set: { heightFt: i } }]);
  const at = Scene.sceneText(f.get().scene), copy = path.join(f.dir, e + ".json");
  fs.writeFileSync(copy, "{"); f.start();
  assert.equal(f.get().revision, e + 3); assert.equal(Scene.sceneText(f.get().scene), at);
  assert.equal(f.run("o0", 0, [add(wall("w1"))]).revision, 1, "what was answered is still known");
  assert.match(f.warnings.join("\n"), new RegExp("Copy " + e + " "));
  // the newest copy is bad and the edits up to it are gone too
  const g = drafts(t); for (let i = 0; i < e; i++) g.run("o" + i, i, i ? [{ type: "changeEntity", id: "w1", set: { heightFt: i } }] : [add(wall("w1"))]);
  fs.writeFileSync(path.join(g.dir, e + ".json"), "{"); fs.truncateSync(path.join(g.dir, "0.jsonl"), 0);
  const left = fs.readdirSync(g.dir); g.start();
  assert.throws(() => g.get(), code("DRAFT_DAMAGED", 500)); assert.deepEqual(fs.readdirSync(g.dir), left);
});

test("a full disk changes nothing, and the same request works once there is room", t => {
  let full = false;
  const f = drafts(t, { store: s => ({ ...s, project: s.project, appendEdit(...a) { if (full) throw Object.assign(new Error("full"), { code: "ENOSPC" }); return s.appendEdit(...a); } }) });
  f.run("a", 0, [add(wall("w1"))]); full = true;
  assert.throws(() => f.run("b", 1, [add(wall("w2", 2048))]), code("STORAGE_FULL", 507));
  assert.deepEqual([f.get().revision, ids(f)], [1, ["w1"]]); full = false;
  assert.equal(f.run("b", 1, [add(wall("w2", 2048))]).revision, 2);
});

test("a project is only there in its own game, and ids never become paths", t => {
  const f = drafts(t);
  assert.deepEqual(f.d.projects("game-b"), []);
  for (const id of [f.project, "../" + f.project, "", "map-none", "a".repeat(41)]) assert.throws(() => f.d.draft("game-b", id, f.board, "one"), code("NO_PROJECT", 404), id);
  assert.throws(() => f.d.draft("game-a", f.project, "../../x", "one"), code("NO_BOARD", 404));
  for (const name of ["", " ", "a\nb", "<b>", "x".repeat(81), 7]) assert.throws(() => f.d.createProject("game-a", { operationId: "p2", name }), code("BAD_NAME", 400));
  assert.throws(() => f.d.createBoard("game-a", f.project, { operationId: "b2", name: "Big", grid: { ...GRID, columns: 1000 } }), code("BAD_NUMBER", 422));
  assert.throws(() => f.d.createProject("game-a", { operationId: "p2", name: "X", gameId: "game-b" }), code("BAD_REQUEST"));
});

// ----- the addresses -----
test("the addresses: off by default", async t => {
  const f = await apiFixture(t), dm = await f.screen("dm", "Test DM");
  assert.equal((await f.get("/api/map-projects", { "x-connection": dm.id })).status, 404);
  assert.equal(fs.existsSync(path.join(f.data, "atlas")), false);
});

test("the addresses: a DM draws from two screens, a player gets nothing, and a killed server loses nothing", async t => {
  const f = await apiFixture(t, { env: { MAP_BUILDER: "1" } });
  const one = await f.screen("dm", "Test DM"), two = await f.screen("dm", "Test DM"), player = await f.screen("player", "Brin");
  const as = s => ({ "x-connection": s.id }), post = async (p, b, h) => { const r = await f.post("/api/v1/map-projects" + p, b, h); return { status: r.status, body: await r.json() }; };
  for (const h of [{}, f.dmHeaders(), as(player), { ...f.dmHeaders(), ...as(player) }]) {
    assert.equal((await f.get("/api/map-projects", h)).status, 403);
    assert.equal((await post("", { operationId: "x", name: "X" }, h)).status, 403);
  }
  const project = (await post("", { operationId: "p", name: "Harbor" }, as(one))).body.id;
  const board = await post("/" + project + "/boards", { operationId: "b", name: "Pier", grid: GRID }, as(one)); assert.equal(board.status, 201);
  const edit = (operationId, expectedRevision, commands, more) => ({ operationId, expectedRevision, boardId: board.body.id, commands, ...more }), at = "/" + project + "/commands";
  const heard = player.messages.length;
  assert.deepEqual((await post(at, edit("a", 0, [add(wall("w1")), add(door("d1", "w1"))]), as(one))).body, { operationId: "a", revision: 1, changedIds: ["d1", "w1"], published: false });
  const stale = await post(at, edit("b", 0, [add(wall("w2", 2048))], { takeOver: true }), as(two));
  assert.deepEqual([stale.status, stale.body.error.code, stale.body.error.revision], [409, "STALE_REVISION", 1]);
  const wrong = await post(at, edit("c", 1, [{ type: "removeEntity", id: "w1" }]), as(one));
  assert.deepEqual([wrong.status, wrong.body.error.code, wrong.body.error.ids], [422, "MISSING_LINK", ["d1", "w1"]]);
  assert.equal((await post(at, "{", as(one))).status, 400);
  assert.equal((await post(at, " ".repeat(1024 * 1024 + 1), as(one))).status, 413);
  assert.equal((await f.get("/api/map-projects/" + project + "/commands", as(one))).status, 405);
  for (const p of ["/atlas/" + project + "/project.json", "/api/map-projects/" + project]) assert.notEqual((await f.get(p, as(player))).status, 200, p);
  assert.equal(player.messages.slice(heard).filter(m => JSON.stringify(m).includes(project)).length, 0);
  const gone = new Promise(done => f.s.child.once("exit", done)); f.s.child.kill("SIGKILL"); await gone; // no chance to save anything on the way out
  await f.s.stop(); await f.s.start();
  const back = await f.screen("dm", "Test DM"), r = await f.get("/api/map-projects/" + project + "/boards/" + board.body.id + "/draft", as(back)), draft = await r.json();
  assert.deepEqual([draft.revision, draft.scene.entities.map(e => e.id), draft.canUndo, draft.editing], [1, ["w1", "d1"], true, null]);
  assert.deepEqual((await (await f.get("/api/map-projects", as(back))).json()).projects.map(p => [p.name, p.boards.length]), [["Harbor", 1]]);
});
