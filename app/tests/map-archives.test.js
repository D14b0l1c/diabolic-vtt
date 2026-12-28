// Run from repository root: node --test app/tests/map-archives.test.js
// The drawings of a campaign's rooms go with it (engine/map-atlas-pack.js): from a Create session to the library, as a ZIP to another
// server, played there and drawn on there. And what a folder made by somebody else cannot do.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Pack = require("../engine/map-atlas-pack.js");
const Geometry = require("../engine/scene-geometry.js");
const { apiFixture } = require("./api-test-kit.js");

const DATABASE = process.env.BUILDER_STORE === "1"; // the maps are in the database (map-draft-server.test.js)
async function inDatabase(data) {
  const storage = await require("../storage/beside-files.js").store(data), { maps } = require("../storage/repositories/library.js").create(storage), out = [];
  for (const { id } of await maps.projects({ all: true })) out.push((await maps.read(id)).document);
  await storage.close(); return out;
}
const T = Geometry.TICKS, STARTER = path.join(__dirname, "..", "..", "VTT Engine", "Starter Campaign"), KIT = path.join(__dirname, "..", "client", "map-kits", "harbor-kit", "1.0.0");
const PLAN = fs.readFileSync(path.join(KIT, "rug.png")), DIGEST = "sha256:" + crypto.createHash("sha256").update(PLAN).digest("hex"); // 192 x 288
const add = entity => ({ type: "addEntity", entity: { layerId: "structure", ...entity } });
const HARBOR = [add({ id: "wall-mid", kind: "wall", a: [3 * T, 0], b: [3 * T, 9 * T] }), add({ id: "hidden-door", kind: "opening", parentId: "wall-mid", offsetTicks: 2 * T, widthTicks: T, type: "door", secret: true }), add({ id: "lamp", kind: "light", at: [1.5 * T, 1.5 * T], brightFt: 20, dimFt: 40 })];
const answer = async r => { const text = await r.text(); let body = text; try { body = JSON.parse(text); } catch {} return { status: r.status, body }; };

async function host(t) {
  const f = await apiFixture(t, { env: { MAP_BUILDER: "1" } });
  fs.rmSync(f.content, { recursive: true, force: true }); fs.cpSync(STARTER, f.content, { recursive: true });
  f.json = async (p, body, headers = {}) => answer(await f.post(p, body, { "content-type": "application/json", ...headers }));
  f.create = async (campaign, mode) => { // a Create session, or a game, with its DM
    const g = await f.json("/api/games", { campaign, ...(mode ? { mode } : { name: "Night at the harbor" }) }, f.key ? { "x-game-key": f.key } : {}); assert.ok(g.status < 300, JSON.stringify(g.body)); f.key = g.body.dmKey;
    const dm = await f.screen("dm", "Builder", "&gamekey=" + encodeURIComponent(f.key)), as = { "x-connection": dm.id };
    return { id: g.body.game.id, code: g.body.game.joinCode, dm, as, get: async p => answer(await f.get(p, as)), post: (p, b) => f.json(p, b, as), send: async (p, bytes) => answer(await fetch(f.base + p, { method: "POST", body: bytes, headers: as })),
      keep: async () => { const r = await f.json("/api/games/" + g.body.game.id + "/save-to-library", undefined, { "x-game-key": f.key }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r; } };
  };
  return f;
}
const files = dir => Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => { const p = path.join(e.parentPath || e.path, e.name); return [path.relative(dir, p), crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex")]; }).sort());

test("the harbor is drawn, exported, and played and drawn on at a server that never saw it", { timeout: 180000 }, async t => {
  const home = await host(t), made = await home.json("/api/library/campaigns", { title: "Harbor Tales" }), c = await home.create(made.body.ref, "authoring"), P = "/api/map-projects";
  const project = (await c.post(P, { operationId: "p", name: "Harbor" })).body.id; assert.equal((await c.send(P + "/" + project + "/assets?name=My+plan", PLAN)).status, 201);
  const board = (await c.post(P + "/" + project + "/boards", { operationId: "b", name: "Harbor house", ambient: "dark", background: { digest: DIGEST }, grid: { squareSizePx: 32, offsetXPx: 0, offsetYPx: 0 } })).body.id;
  assert.equal((await c.post(P + "/" + project + "/commands", { operationId: "c", expectedRevision: 0, boardId: board, commands: HARBOR })).status, 200);
  const put = (s, project, operationId, revision) => s.send(P + "/" + project + "/publish?" + new URLSearchParams({ operationId, boardId: board, expectedRevision: revision }), PLAN);
  const first = await put(c, project, "one", 1); assert.equal(first.status, 200, JSON.stringify(first.body));
  const drawn = (await c.get(P + "/" + project + "/boards/" + board + "/draft")).body.scene;
  await c.keep();

  const folder = path.join(home.data, "campaigns", "custom", "harbor-tales"), atlas = path.join(folder, "content", "atlas"), ref = "/api/library/export?ref=custom/harbor-tales";
  assert.deepEqual(Object.keys(files(atlas)), ["atlas.json", path.join("boards", project + "-" + board + ".json"), path.join("pictures", DIGEST.slice(7) + ".png")]);
  // the picture's owner has not said that it may leave
  const kept = await answer(await home.get(ref)); assert.deepEqual([kept.status, kept.body.error.code], [409, "PICTURE_NOT_CLEARED"]); assert.match(kept.body.error.message, /My plan/);
  const about = b => c.post(P + "/" + project + "/assets/" + DIGEST.slice(7), b);
  assert.equal((await about({ redistribution: "with-attribution" })).body.error.code, "BAD_LICENSE"); assert.deepEqual((await about({ redistribution: "with-attribution", creator: "Ada" })).body.license, { id: "not stated", attribution: "Ada", redistribution: "with-attribution" });
  await c.keep(); const zip = Buffer.from(await (await home.get(ref)).arrayBuffer()), was = files(atlas); await c.keep(); assert.deepEqual(files(atlas), was, "saved again unchanged, it is the same");

  // another server, with nothing but the ZIP
  const away = await host(t), came = await fetch(away.base + "/api/library/import", { method: "POST", body: zip, headers: { "content-type": "application/zip" } }); assert.equal(came.status, 201, await came.clone().text());
  const again = await away.create("custom/harbor-tales", "authoring"), list = (await again.get(P)).body; assert.deepEqual([list.warning, list.projects.map(p => [p.name, p.boards.map(b => b.name)])], [undefined, [["Harbor", ["Harbor house"]]]]);
  const mine = list.projects[0].id, open = (await again.get(P + "/" + mine + "/boards/" + board + "/draft")).body; assert.deepEqual(open.scene, drawn);
  assert.deepEqual([open.published.version, open.published.url, open.published.releaseId], [1, "/content/Lairs/images/Harbor%20house%20map.png", first.body.releaseId]);
  assert.deepEqual((await again.get(P)).body.projects.length, 1, "taken once");
  await again.keep(); assert.deepEqual(files(path.join(away.data, "campaigns", "custom", "harbor-tales", "content", "atlas")), was, "through another server and back, it is the same");
  assert.equal((await again.post(P + "/" + mine + "/commands", { operationId: "more", expectedRevision: 0, boardId: board, commands: [add({ id: "w2", kind: "wall", a: [0, 6 * T], b: [3 * T, 6 * T] })] })).status, 200);
  const second = await put(again, mine, "two", 1); assert.deepEqual([second.body.version, second.body.name], [2, "Harbor house v2"]);

  // a game of it: the room is played with its wall, and no player gets the drawing
  const game = await away.create("custom/harbor-tales"), url = open.published.url; assert.ok((await game.get("/api/catalog")).body.maps.some(m => m.url === url));
  const config = (await game.get("/api/map-configuration?map=" + encodeURIComponent(url))).body; assert.deepEqual([config.configuration.vision.walls.length, config.configuration.vision.doors.length, config.configuration.vision.ambient], [2, 1, "dark"]);
  const player = await away.screen("player", "Brin", "&code=" + game.code);
  for (const s of [player, game.dm]) for (const f of ["atlas.json", "boards/" + project + "-" + board + ".json", "pictures/" + DIGEST.slice(7) + ".png", "../ATLAS/atlas.json"]) assert.ok([403, 404].includes((await away.get("/content/content/atlas/" + f, { "x-connection": s.id })).status), f);
  assert.ok(!JSON.stringify(player.messages).includes("hidden-door"));
});

test("a copy of a game has the drawings, and changing one leaves the other", { timeout: 60000 }, async t => {
  const f = await host(t), made = await f.json("/api/library/campaigns", { title: "Twins" }), c = await f.create(made.body.ref, "authoring"), project = (await c.post("/api/map-projects", { operationId: "p", name: "Harbor" })).body.id;
  assert.equal((await c.post("/api/map-projects/" + project + "/boards", { operationId: "b", name: "Pier", grid: { columns: 8, rows: 8, feetPerSquare: 5, pixelsPerSquare: 40 } })).status, 201);
  const copy = await f.json("/api/games/" + c.id + "/duplicate", { name: "Copy" }, { "x-game-key": f.key }); assert.ok(copy.status < 300, JSON.stringify(copy.body));
  assert.equal((await c.get("/api/map-projects")).body.projects.length, 1);
  if (DATABASE) await f.s.stop(); // its database has one user at a time
  const root = path.join(f.data, "atlas"), projects = DATABASE ? await inDatabase(f.data) : fs.readdirSync(root).filter(n => n.startsWith("map-")).map(n => JSON.parse(fs.readFileSync(path.join(root, n, "project.json"), "utf8")));
  assert.deepEqual(projects.map(p => [p.gameId, p.name, p.boards[0].name]).sort(), [[c.id, "Harbor", "Pier"], [copy.body.game.id, "Harbor", "Pier"]].sort());
});

test("a region map goes with its campaign, and is travelled where nothing is drawn", { timeout: 180000 }, async t => {
  const home = await host(t), made = await home.json("/api/library/campaigns", { title: "Two Rooms" }), c = await home.create(made.body.ref, "authoring"), P = "/api/map-projects", project = (await c.post(P, { operationId: "p", name: "Coast" })).body.id, base = P + "/" + project, at = {};
  assert.equal((await c.send(base + "/assets?name=Plan&redistribution=allowed", PLAN)).status, 201);
  for (const name of ["Pier", "Reef"]) {
    at[name] = (await c.post(base + "/boards", { operationId: name, name, background: { digest: DIGEST }, grid: { squareSizePx: 32, offsetXPx: 0, offsetYPx: 0 } })).body.id;
    assert.equal((await c.send(base + "/publish?" + new URLSearchParams({ operationId: "put" + name, boardId: at[name], expectedRevision: 0 }), PLAN)).status, 200);
  }
  const atlas = { schemaVersion: 1, places: [{ id: "coast", kind: "region", name: "Coast", discovery: "known" }, { id: "reef", parentId: "coast", kind: "ocean", name: "Hidden Reef", discovery: "visit", boardId: at.Reef }], regions: [],
    anchors: [{ id: "a", boardId: at.Pier, name: "Ladder", at: [5, 8], size: [1, 1] }, { id: "b", boardId: at.Reef, name: "Water", at: [0, 0], size: [1, 1] }], links: [{ id: "dive", from: "a", to: "b", name: "Dive", minutes: 5, party: "one" }], start: "a" };
  assert.equal((await c.post(base + "/atlas", { operationId: "a", expectedRevision: 0, atlas })).status, 200); const live = await c.post(base + "/atlas/publish", { operationId: "b", expectedRevision: 1 }); assert.deepEqual(live.body.inGame, { current: true }, JSON.stringify(live.body));
  await c.keep(); const zip = Buffer.from(await (await home.get("/api/library/export?ref=custom/two-rooms")).arrayBuffer());

  const away = await host(t), came = await fetch(away.base + "/api/library/import", { method: "POST", body: zip, headers: { "content-type": "application/zip" } }); assert.equal(came.status, 201, await came.clone().text());
  const again = await away.create("custom/two-rooms", "authoring"), mine = (await again.get(P)).body.projects[0].id, open = (await again.get(P + "/" + mine + "/atlas")).body; assert.deepEqual(open.atlas, atlas); assert.deepEqual([open.inGame && true, open.findings.map(f => f.severity)], [true, ["warning"]]);
  const game = await away.create("custom/two-rooms"), maps = (await game.get("/api/catalog")).body.maps, url = n => maps.find(m => m.name === n).url;
  const player = await away.screen("player", "Brin", "&code=" + game.code), act = a => away.json("/api/action", { ...a, connection: player.id }, { "x-connection": player.id }), dm = a => away.json("/api/action", a, game.as);
  assert.ok((await act({ type: "sheet", sheet: { id: "hero-brin", name: "Brin", owner: "Brin", hp: 9, hpMax: 9 } })).status < 300); await act({ type: "playing", id: "hero-brin" }); await dm({ type: "map", url: url("Pier") });
  const state = s => s.messages.filter(m => m.state).at(-1).state, wait = async (what, f) => { for (let i = 0; i < 400; i++) { const v = f(); if (v) return v; await new Promise(r => setTimeout(r, 15)); } assert.fail(what); };
  const token = await wait("on the pier", () => state(game.dm).tokens.find(k => k.sheetId === "hero-brin" && k.map === url("Pier"))); await dm({ type: "move", id: token.id, x: 5.5 / 6, y: 8.5 / 9 });
  const way = await wait("the ladder is seen", () => ((state(player).playerExits || {}).exits || []).find(x => x.travel && x.travel.here)); assert.equal(way.to, "Hidden Reef");
  assert.deepEqual((await act({ type: "atlasTravel", heroId: "hero-brin", id: way.travel.id, requestId: "r" })).body, { went: "hero-brin" }); await wait("at the reef", () => state(player).tokens.some(k => k.sheetId === "hero-brin" && k.map === url("Reef")));
  assert.ok([403, 404].includes((await away.get("/content/content/atlas/travel.json", { "x-connection": player.id })).status));
});

test("a folder that does not hold what it says is refused whole", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-atlas-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const scene = { schemaVersion: 1, boardId: "b", role: "tactical", grid: { columns: 6, rows: 9, feetPerSquare: 5, squareSizePx: 32, offsetXPx: 0, offsetYPx: 0, widthPx: 192, heightPx: 288 }, frame: { datumId: "ground", originElevationFt: 0, axisSign: 1 }, ambient: "bright", background: { digest: DIGEST }, packRefs: [], layers: [{ id: "ground", order: 0, locked: false }], entities: [] };
  const picture = { digest: DIGEST, mime: "image/png", bytes: PLAN.length, width: 192, height: 288, name: "Plan", license: { id: "own", redistribution: "allowed" }, read: () => PLAN };
  const project = () => ({ id: "map-1", name: "Harbor", boards: [{ id: "b", name: "Pier", scene: structuredClone(scene) }], pictures: [{ ...picture }] }), root = path.join(dir, "content", "atlas");
  assert.deepEqual(Pack.read(dir), []); Pack.write(dir, [project()]); assert.deepEqual(Pack.read(dir)[0].boards[0].scene, scene); assert.deepEqual(Pack.withheld(Pack.read(dir)), []);
  const spoil = (change, says) => { const p = project(); change(p); Pack.write(dir, [p]); assert.throws(() => Pack.read(dir), says); };
  spoil(p => { p.boards[0].scene.boardId = "c"; }, /another board/); spoil(p => { p.pictures = []; }, /picture under Pier/); spoil(p => { p.boards[0].scene.grid.columns = 7; }, /./);
  spoil(p => { p.name = "<b>"; }, /name/); spoil(p => { p.boards[0].published = { releaseId: "rel_1", version: 1, name: "x", map: "/x", current: true }; }, /map of Pier/); spoil(p => { p.pictures[0].read = () => Buffer.from("other"); }, /not the one/); spoil(p => { p.pictures[0].license = {}; }, /license/);
  const list = change => { Pack.write(dir, [project()]); const f = path.join(root, "atlas.json"), a = JSON.parse(fs.readFileSync(f, "utf8")); change(a); fs.writeFileSync(f, JSON.stringify(a)); };
  list(a => { a.projects[0].id = "../../x"; }); assert.throws(() => Pack.read(dir), /id/); list(a => { a.schemaVersion = 2; }); assert.throws(() => Pack.read(dir), /newer/); list(a => { a.projects[0].pictures[0].mime = "image/svg+xml"; }); assert.throws(() => Pack.read(dir), /picture/);
  list(a => a.projects.push(a.projects[0])); assert.throws(() => Pack.read(dir), /id/);
  Pack.write(dir, [project()]); if (process.platform !== "win32") { const f = path.join(root, "boards", "map-1-b.json"); fs.renameSync(f, f + ".x"); fs.symlinkSync(f + ".x", f); assert.throws(() => Pack.read(dir), /not a file/); }
  Pack.write(dir, []); assert.equal(fs.existsSync(root), false);
});
