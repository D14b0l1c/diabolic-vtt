// Run from repository root: node --test app/tests/map-generators.test.js
// Maps made by the computer (engine/map-generators.js; docs/map-generators.md): the same number gives the same map, all of it can be
// reached by the game's own rules, a part can be made anew, and what the DM did stays. The page itself was tried in a browser.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const Generators = require("../engine/map-generators.js");
const Noise = require("../engine/map-noise.js");
const Reach = require("../engine/map-reach.js");
const Scene = require("../engine/scene-model.js");
const Movement = require("../engine/movement.js");
const { apply, MAX_COMMANDS } = require("../engine/scene-commands.js");
const { compile } = require("../engine/scene-compile.js");
const { apiFixture } = require("./api-test-kit.js");
const T = 1024, kits = [{ id: "expedition-kit", version: "1.0.0" }, { id: "harbor-kit", version: "1.0.0" }], KINDS = Generators.LIST.map(g => g.id);
const blank = (columns = 40, rows = 30) => Scene.validateScene({ schemaVersion: 1, boardId: "b", role: "tactical", grid: { columns, rows, feetPerSquare: 5, pixelsPerSquare: 32 }, frame: { datumId: "ground", originElevationFt: 0, axisSign: 1 }, packRefs: [],
  layers: [{ id: "ground", order: 0 }, { id: "furniture", order: 10 }, { id: "structure", order: 20 }], entities: [] });
const make = (generator, seed, params = {}, scene = blank()) => Generators.propose(scene, { generator, seed, params }, kits), setup = s => compile(s, { map: "/map-uploads/a.png" }).configuration;
const print = s => crypto.createHash("sha256").update(JSON.stringify([s.entities, s.generated])).digest("hex").slice(0, 16), byId = s => new Map(s.entities.map(e => [e.id, JSON.stringify(e)]));
// choices that differ from number to number, over all there are
const varied = (g, n) => Object.fromEntries(g.params.map((q, i) => { const h = (n * 7919 + i * 104729) >>> 0; return [q.id, q.type === "flag" ? h % 2 === 1 : q.type === "choice" ? Object.keys(q.choices)[h % Object.keys(q.choices).length] : q.min + h % (q.max - q.min + 1)]; }));

// If a generator draws something else on purpose, raise its version and write the new fingerprints here.
const GOLDEN = { "land 1": "06fe76c5e46976ac", "land 77": "e9e5f38183fb543f", "coast 1": "6e6246d98da0f8ef", "coast 77": "6260eba1968835d1", "town 1": "b6ac50c082dd9369", "town 77": "d693a5fda0a9ff13", "dungeon 1": "5847edf59b68f4bd", "dungeon 77": "c9abcc0c2c2766ed", "cave 1": "2e00acc7405992c2", "cave 77": "6cc115fc7cf8e7f0", "ocean 1": "cd57d278ea9364b9", "ocean 77": "6989b2d8fdb9199b", "sky 1": "510a3557ce2dc70d", "sky 77": "7774c146eda7e264" };

test("the same number and choices always give the same map", () => {
  for (const id of KINDS) for (const seed of [1, 77]) { const a = make(id, seed); assert.equal(print(a.scene), GOLDEN[id + " " + seed], id + " " + seed); assert.equal(print(make(id, seed).scene), print(a.scene)); }
  for (const id of KINDS) assert.notEqual(print(make(id, 2).scene), print(make(id, 3).scene));
  assert.equal(Noise.hash(1, "a", 2), Noise.hash(1, "a", 2)); assert.notEqual(Noise.hash(1, 2), Noise.hash(2, 1));
});

test("every kind can be played, whatever is chosen, on small boards and large ones", () => {
  for (const g of Generators.LIST) for (const [n, size] of [[1, [24, 16]], [2, [40, 30]], [3, [40, 30]], [4, [61, 37]], [5, [120, 120]]]) {
    const r = make(g.id, n, varied(g, n), blank(...size)), what = g.id + " " + n; setup(r.scene); assert.ok(r.commands.length <= MAX_COMMANDS); assert.deepEqual(Reach.lost(r.scene), [], what); assert.ok(JSON.stringify(r.commands).length < 900000, what);
    assert.deepEqual(apply(blank(...size), r.commands).scene, r.scene, "what is sent makes what was shown"); assert.deepEqual(apply(r.scene, apply(blank(...size), r.commands).inverse).scene, blank(...size), "and one undo takes it back");
  }
});

// From each spot the game's own movement is asked, step by step, with every door that anybody can open standing open
function walk(scene, size) {
  const c = setup(scene), { columns: w, rows: h } = scene.grid, doors = c.vision.doors.map(d => d.locked || d.secret ? d : { ...d, state: "open" }), config = { ...c.vision, doors }, grid = { width: w * 32, height: h * 32, ...c.grid }, at = (x, y) => ({ x: (x + size / 2) / w, y: (y + size / 2) / h });
  const first = scene.generated.spots[0], seen = new Set(), todo = []; for (let y = 0; y < first.size[1]; y++) for (let x = 0; x < first.size[0]; x++) if (first.at[0] + x + size <= w && first.at[1] + y + size <= h) { seen.add((first.at[1] + y) * w + first.at[0] + x); todo.push([first.at[0] + x, first.at[1] + y]); }
  while (todo.length) { const [x, y] = todo.pop(); for (const [dx, dy] of Noise.SIDES) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a + size > w || b + size > h || seen.has(b * w + a)) continue; if (Movement.blocked({ config, grid, from: at(x, y), to: at(a, b), size }).blocked) continue; seen.add(b * w + a); todo.push([a, b]); } }
  return seen;
}
test("the game itself lets a hero walk to every way in and every room", { timeout: 120000 }, () => {
  for (const [id, params, size] of [["dungeon", { rooms: 10, exits: 3, secrets: true, loops: 60 }, 1], ["dungeon", { rooms: 6, wide: true }, 2], ["cave", { exits: 3, shaft: true, mine: true }, 1], ["cave", { open: 47, exits: 4 }, 1], ["town", { houses: 6, wall: true }, 1], ["sky", { kind: "space", landings: 3 }, 1]]) for (const seed of [4, 9]) {
    const { scene } = make(id, seed, params, blank(36, 26)), seen = walk(scene, size), w = scene.grid.columns, there = (x, y) => [[0, 0], [1, 0], [0, 1], [1, 1]].slice(0, size > 1 ? 4 : 1).some(([a, b]) => seen.has((y - b) * w + x - a));
    for (const s of scene.generated.spots) { let some = false; for (let y = 0; y < s.size[1]; y++) for (let x = 0; x < s.size[0]; x++) if (there(s.at[0] + x, s.at[1] + y)) some = true; assert.ok(some, id + " " + seed + ": " + s.name); }
    for (const e of scene.entities) if (/^gen-(room-\d+-\d+|home-\d+)$/.test(e.id)) { const [[x0, y0], , [x1, y1]] = e.points; assert.ok(there(Math.floor((x0 + x1) / 2 / T), Math.floor((y0 + y1) / 2 / T)), id + " " + seed + ": " + e.id); }
    const mine = Reach.explore(scene, [scene.generated.spots[0].at], { size, free: scene.generated.free }); if (id !== "sky") for (let i = 0; i < mine.length; i++) if (mine[i]) assert.ok(seen.has(i), "the check of a drawing promises nothing the game does not hold");
  }
});

test("bridges join the islands, and without them one has to fly", () => {
  const { scene } = make("sky", 5, { count: 6 }), at = scene.generated.spots.map(s => s.at), feet = Reach.explore(scene, [at[0]]), w = scene.grid.columns; assert.ok(feet[at[1][1] * w + at[1][0]]); assert.equal(scene.generated.free, false);
  const cut = apply(scene, scene.entities.filter(e => /^gen-span/.test(e.id)).map(e => ({ type: "removeEntity", id: e.id }))).scene; assert.equal(Reach.explore(cut, [at[0]])[at[1][1] * w + at[1][0]], 0); assert.deepEqual(Reach.lost(cut), [scene.generated.spots[1].name]);
  assert.equal(make("sky", 5, { count: 6, bridges: false }).scene.generated.free, true);
});

test("the sea's surface and its bed have the same places to dive", () => {
  for (const seed of [3, 8]) { const [bed, top] = ["bed", "surface"].map(show => make("ocean", seed, { show, dives: 3 }).scene); assert.deepEqual(bed.generated.spots.map(s => s.at), top.generated.spots.map(s => s.at)); assert.deepEqual([bed.environmentId, top.environmentId], ["reef", "sea-surface"]); assert.ok(bed.entities.some(e => e.elevationFt === -30)); }
});

test("lamps, furniture and chests take their dice from elsewhere than rooms and ways", () => {
  const drawn = s => s.entities.filter(e => ["wall", "opening", "floor", "path"].includes(e.kind)).map(e => JSON.stringify(e));
  assert.deepEqual(drawn(make("dungeon", 6, { lit: 0 }).scene), drawn(make("dungeon", 6, { lit: 100 }).scene)); for (const id of ["dungeon", "town", "cave", "coast"]) { const a = make(id, 6).scene, b = Generators.propose(a, { things: 5 }, kits).scene; assert.deepEqual(drawn(b), drawn(a), id); assert.notEqual(print(b), print(a), id); assert.equal(b.generated.things, 5); }
});

test("an area made anew is joined to the rest, and what lies outside stays", () => {
  for (const g of Generators.LIST) for (const seed of [1, 2, 3]) {
    const { scene } = make(g.id, seed, seed === 3 ? varied(g, 3) : {}, blank(48, 36)), area = [12, 9, 24, 18], r = Generators.propose(scene, { area, seed: 50 + seed }, kits), a = byId(scene), b = byId(r.scene), what = g.id + " " + seed; setup(r.scene); assert.deepEqual(Reach.lost(r.scene), [], what); assert.equal(r.scene.generated.parts.length, 1);
    const outside = e => { const all = e.at ? [e.at] : e.a ? [e.a, e.b] : []; return all.length && all.every(([x, y]) => x < 11 * T || y < 8 * T || x > 37 * T || y > 28 * T); }, same = e => !outside(e) || a.get(e.id) === b.get(e.id);
    for (const e of [...scene.entities, ...r.scene.entities]) if (!["light", "prop"].includes(e.kind) && g.id !== "cave") assert.ok(same(e), what + ": " + e.id); if (g.id === "cave") assert.ok(scene.entities.filter(e => e.kind === "wall" && !same(e)).length < 6);
    assert.deepEqual(r.scene.generated.spots.map(s => [s.name, s.at]), scene.generated.spots.map(s => [s.name, s.at]), what + ": the ways in stay"); assert.equal(print(Generators.propose(scene, { area, seed: 50 + seed }, kits).scene), print(r.scene));
  }
  const twice = Generators.propose(Generators.propose(make("dungeon", 4).scene, { area: [0, 0, 20, 20], seed: 1 }, kits).scene, { area: [18, 8, 20, 20], seed: 2 }, kits).scene; setup(twice); assert.equal(twice.generated.parts.length, 2);
});

test("what the DM changed, added, took away or locked stays", () => {
  const { scene } = make("dungeon", 12), chair = scene.entities.find(e => e.kind === "prop" && e.asset !== "harbor-kit/stairs"), gone = scene.entities.filter(e => e.kind === "prop" && e.id !== chair.id && e.asset !== "harbor-kit/stairs")[1], door = scene.entities.find(e => e.kind === "opening");
  const mine = { id: "rug", kind: "prop", layerId: "furniture", at: [5 * T, 5 * T], asset: "harbor-kit/rug", turn: 0 }, edited = apply(scene, [{ type: "changeEntity", id: chair.id, set: { turn: 45 } }, { type: "removeEntity", id: gone.id }, { type: "addEntity", entity: mine }, { type: "changeEntity", id: door.id, set: { locked: true } }]).scene;
  const r = Generators.propose(edited, { generator: "dungeon", seed: 13 }, kits), find = id => r.scene.entities.find(e => e.id === id); assert.equal(find(chair.id).turn, 45); assert.deepEqual(find("rug"), mine); assert.equal(find(door.id).locked, true); assert.ok(find(door.parentId), "a wall with a door the DM changed"); assert.ok(r.counts.kept >= 3); assert.ok(r.notes.some(n => /stay as they are/.test(n)));
  const again = Generators.propose(edited, { things: 0 }, kits); assert.equal(again.scene.entities.some(e => e.id === gone.id), false, "what was taken away does not come back"); assert.deepEqual(again.scene.entities, edited.entities);
  const locked = apply(scene, [{ type: "changeLayer", id: "furniture", set: { locked: true } }]).scene, s = Generators.propose(locked, { generator: "dungeon", seed: 14 }, kits); assert.deepEqual(s.scene.entities.filter(e => e.layerId === "furniture"), scene.entities.filter(e => e.layerId === "furniture")); assert.ok(s.notes.some(n => /locked layer/.test(n)));
  // a wall across the only way: the page and the check say so
  const { scene: cave } = make("cave", 3, { exits: 2 }), [x, y] = cave.generated.spots[1].at, box = [[x - 1, y - 1], [x + 2, y - 1], [x + 2, y + 2], [x - 1, y + 2]].map(p => p.map((v, i) => Math.max(0, Math.min([40, 30][i], v)) * T)); const shut = apply(cave, box.map((a, i) => ({ type: "addEntity", entity: { id: "w" + i, kind: "wall", layerId: "structure", a, b: box[(i + 1) % 4] } }))).scene; assert.deepEqual(Reach.lost(shut), [cave.generated.spots[1].name]);
});

test("what cannot be made is said in words, and a room of another version still opens", () => {
  const no = (scene, ask, code, k = kits) => assert.throws(() => Generators.propose(scene, ask, k), { code });
  no(blank(), { generator: "maze", seed: 1 }, "BAD_CHOICE"); no(blank(), { generator: "dungeon", seed: -1 }, "BAD_CHOICE"); no(blank(), { generator: "dungeon", seed: 1, params: { rooms: 99 } }, "BAD_CHOICE"); no(blank(), { generator: "dungeon", seed: 1, params: { colour: 1 } }, "BAD_CHOICE"); no(blank(), { area: [0, 0, 9, 9], seed: 1 }, "NOT_MADE"); no(blank(10, 10), { generator: "town", seed: 1 }, "TOO_SMALL"); no(blank(), { generator: "dungeon", seed: 1 }, "NO_KIT", []);
  const { scene } = make("dungeon", 1); no(scene, { area: [0, 0, 5, 9], seed: 1 }, "BAD_CHOICE"); no(scene, { area: [30, 0, 11, 9], seed: 1 }, "BAD_CHOICE");
  const old = Scene.validateScene({ ...scene, generated: { ...scene.generated, version: 9 } }), odd = Scene.validateScene({ ...scene, generated: { generator: "from-later", version: 3, seed: 1, params: { deep: true } } }); assert.deepEqual(setup(old), setup(scene)); assert.deepEqual(setup(odd), setup(scene)); no(old, { area: [0, 0, 9, 9], seed: 1 }, "OTHER_VERSION");
  assert.ok(Generators.propose(old, { generator: "dungeon", seed: 2 }, kits).counts.removed > 0, "made anew as a whole");
  for (const g of [{ seed: 1 }, { ...scene.generated, seed: 1.5 }, { ...scene.generated, params: { a: {} } }, { ...scene.generated, spots: [{ name: "<b>", at: [0, 0], size: [1, 1] }] }, { ...scene.generated, spots: [{ name: "Far", at: [39, 0], size: [2, 1] }] }, { ...scene.generated, more: 1 }]) assert.throws(() => Scene.validateScene({ ...scene, generated: g }), { name: "SceneError" });
});

test("a map made in the page is saved, checked and undone by the server, and players get nothing of it", { timeout: 60000 }, async t => {
  const f = await apiFixture(t, { env: { MAP_BUILDER: "1" } }), dm = await f.screen("dm", "Test DM"), ada = await f.screen("player", "Ada"), as = s => ({ "x-connection": s.id }), P = "/api/map-projects";
  const call = async (p, b, s = dm) => { const r = b === undefined ? await f.get(p, as(s)) : await f.post(p, b, as(s)); return { status: r.status, body: await r.json() }; };
  const at = P + "/" + (await call(P, { operationId: "p", name: "Vale" })).body.id, board = (await call(at + "/boards", { operationId: "b", name: "Deep", grid: { columns: 40, rows: 30, feetPerSquare: 5, pixelsPerSquare: 40 } })).body.id, draft = async () => (await call(at + "/boards/" + board + "/draft")).body;
  const first = await draft(), made = Generators.propose(first.scene, { generator: "dungeon", seed: 5 }, kits), send = (operationId, expectedRevision, commands, s) => call(at + "/commands", { operationId, expectedRevision, boardId: board, commands }, s);
  assert.equal((await send("x", first.revision, made.commands, ada)).status, 403); const kept = await send("m", first.revision, made.commands); assert.equal(kept.status, 200, JSON.stringify(kept.body)); assert.deepEqual((await draft()).scene, made.scene);
  const check = async () => (await call(at + "/validate", { boardId: board })).body; assert.equal((await check()).playable, true); assert.ok(!(await check()).findings.some(x => x.code === "NO_WAY_IN"));
  const [x, y] = made.scene.generated.spots[1].at, box = [[x, y], [x + 1, y], [x + 1, y + 2], [x, y + 2]].map(p => p.map(v => v * T)), shut = await send("w", kept.body.revision, box.map((a, i) => ({ type: "addEntity", entity: { id: "w" + i, kind: "wall", layerId: "structure", a, b: box[(i + 1) % 4] } }))); assert.equal(shut.status, 200); assert.ok((await check()).findings.some(q => q.code === "NO_WAY_IN" && /Stairs 2/.test(q.message)));
  const undo = await send("u1", shut.body.revision, [{ type: "undo" }]); await send("u2", undo.body.revision, [{ type: "undo" }]); assert.deepEqual((await draft()).scene, first.scene);
  for (const n of ["map-noise", "map-reach", "map-generators"]) assert.equal((await f.get("/engine/" + n + ".js")).status, 200); const page = await fetch(f.base + "/"); assert.match(page.headers.get("content-security-policy"), /worker-src 'self'/);
  const worker = fs.readFileSync(path.join(__dirname, "..", "client", "map-generator-worker.js"), "utf8"); for (const m of worker.matchAll(/"(\/engine\/[^"]+)"/g)) assert.equal((await f.get(m[1])).status, 200, m[1]);
});
