// Run from repository root: node --test app/tests/map-library.test.js
// Maps that belong to no game (docs/map-library.md): made, renamed, copied and deleted with nobody at the table, saved as a file and
// brought in at another server, and put into a game, a game that waits and a campaign, which afterwards have nothing to do with them.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const MapFile = require("../engine/map-file.js");
const Geometry = require("../engine/scene-geometry.js");
const { apiFixture, until } = require("./api-test-kit.js");

const DATABASE = process.env.BUILDERS === "1"; // the same, with the maps in the database (map-draft-server.test.js)

const T = Geometry.TICKS, B = "/api/builder/map", STARTER = path.join(__dirname, "..", "..", "VTT Engine", "Starter Campaign");
const PLAN = fs.readFileSync(path.join(__dirname, "..", "client", "map-kits", "harbor-kit", "1.0.0", "rug.png")), DIGEST = "sha256:" + crypto.createHash("sha256").update(PLAN).digest("hex"); // 192 x 288
const wall = (id, y) => ({ type: "addEntity", entity: { layerId: "structure", id, kind: "wall", a: [0, y * T], b: [3 * T, y * T] } });
const answer = async r => { const text = await r.text(); let body = text; try { body = JSON.parse(text); } catch {} return { status: r.status, body }; };

async function host(t, env = {}) {
  const f = await apiFixture(t, { env: { MAP_BUILDER: "1", ...env } });
  fs.rmSync(f.content, { recursive: true, force: true }); fs.cpSync(STARTER, f.content, { recursive: true });
  const page = { "x-screen": "page-0001" };
  f.ask = async (method, p, body, headers = {}) => answer(await fetch(f.base + p, { method, headers: { ...page, ...(body && !Buffer.isBuffer(body) ? { "content-type": "application/json" } : {}), ...headers }, body: body && !Buffer.isBuffer(body) ? JSON.stringify(body) : body }));
  f.ok = async (...a) => { const r = await f.ask(...a); assert.ok(r.status < 300, a.slice(0, 2).join(" ") + ": " + JSON.stringify(r.body).slice(0, 400)); return r.body; };
  // a map with one room over a picture of the maker's own
  f.map = async name => {
    const { id } = await f.ok("POST", B, { operationId: "new", name }); await f.ok("POST", B + "/" + id + "/assets?name=Plan&creator=Ada&redistribution=with-attribution", PLAN);
    const board = (await f.ok("POST", B + "/" + id + "/boards", { operationId: "room", name: "Boathouse", background: { digest: DIGEST }, grid: { squareSizePx: 32, offsetXPx: 0, offsetYPx: 0 } })).id;
    await f.ok("POST", B + "/" + id + "/commands", { operationId: "draw", expectedRevision: 0, boardId: board, commands: [wall("w1", 2)] }); return { id, board };
  };
  f.scene = async (id, board) => (await f.ok("GET", B + "/" + id + "/boards/" + board + "/draft")).scene;
  return f;
}

test("a map is made, renamed, copied and deleted with no game and nobody at the table", async t => {
  const f = await host(t), { id, board } = await f.map("Old harbor"), list = async () => (await f.ok("GET", B)).things;
  const [one] = await list(); assert.deepEqual([one.id, one.kind, one.name, one.rooms, typeof one.rev, one.pictures], [id, "map", "Old harbor", [{ id: board, name: "Boathouse" }], "number", 1]); assert.ok(Date.parse(one.updatedAt) > 0);
  assert.equal((await f.ok("POST", B + "/" + id + "/rename", { name: "New harbor" })).name, "New harbor");
  assert.equal((await f.ok("POST", B + "/" + id + "/boards/" + board + "/rename", { name: "Shed" })).boards[0].name, "Shed");
  assert.equal((await f.ask("POST", B + "/" + id + "/rename", { name: " <b>" })).body.error.code, "BAD_NAME");

  // the copy has everything, once however often it is asked for, and goes its own way
  const copy = await f.ok("POST", B + "/" + id + "/copy", { operationId: "copy", name: "Harbor at night" }); assert.notEqual(copy.id, id);
  assert.equal((await f.ok("POST", B + "/" + id + "/copy", { operationId: "copy", name: "Harbor at night" })).id, copy.id);
  assert.equal((await f.ask("POST", B + "/" + id + "/copy", { operationId: "copy", name: "Another" })).body.error.code, "OPERATION_REUSED");
  await f.ok("POST", B + "/" + copy.id + "/commands", { operationId: "more", expectedRevision: 0, boardId: board, commands: [wall("w2", 4)] });
  assert.equal((await f.scene(copy.id, board)).entities.length, 2); assert.equal((await f.scene(id, board)).entities.length, 1);
  const twin = await f.ok("POST", B + "/" + id + "/boards/" + board + "/copy", { operationId: "twin", name: "Shed two" });
  assert.deepEqual((await f.scene(id, twin.id)).entities, (await f.scene(id, board)).entities); assert.equal((await f.scene(id, twin.id)).boardId, twin.id);

  await f.ok("DELETE", B + "/" + id + "/boards/" + board); assert.deepEqual((await list()).find(m => m.id === id).rooms.map(r => r.name), ["Shed two"]);
  await f.ok("DELETE", B + "/" + id); assert.deepEqual((await list()).map(m => m.name), ["Harbor at night"]);
  assert.equal((await f.ask("DELETE", B + "/" + id)).status, 404); assert.equal((await f.ask("GET", B + "/" + id + "/boards/" + twin.id + "/draft")).status, 404);
  assert.deepEqual((await f.ok("GET", B + "/" + copy.id + "/boards/" + board + "/draft")).scene.entities.length, 2, "the copy is whole without the one it was made of");
  if (!DATABASE) assert.equal(fs.readdirSync(path.join(f.data, "atlas")).some(n => n.includes(id)), false);
});

test("a room on the region map is not deleted under it", async t => {
  const f = await host(t), { id, board } = await f.map("Coast"), atlas = { schemaVersion: 1, places: [{ id: "shed", kind: "building", name: "Shed", discovery: "visit", boardId: board }], regions: [], anchors: [], links: [], start: null };
  const kept = await f.ok("POST", B + "/" + id + "/atlas", { operationId: "a", expectedRevision: 0, atlas }); assert.deepEqual([kept.inGame, kept.findings.some(x => x.code === "NOT_IN_GAME")], [null, false]);
  assert.equal((await f.ask("DELETE", B + "/" + id + "/boards/" + board)).body.error.code, "ON_THE_REGION_MAP");
  assert.equal((await f.ask("POST", B + "/" + id + "/atlas/publish", { operationId: "b", expectedRevision: 1 })).status, 404);
});

test("one map as a file: the same at another server, checked first, and never in the place of another", async t => {
  const f = await host(t), { id, board } = await f.map("Harbor: \"old\""), r = await fetch(f.base + B + "/" + id + "/file", { headers: { "x-screen": "page-0001" } }), file = Buffer.from(await r.arrayBuffer());
  assert.equal(r.status, 200); assert.match(r.headers.get("content-disposition"), /Harbor-%20-old-\.dvttmap\.json$/); assert.doesNotMatch(file.toString(), /page-0001|operationId|@library/);
  const away = await host(t), look = await away.ok("POST", B + "/import?check=1", file);
  assert.deepEqual(look, { name: "Harbor: \"old\"", rooms: [{ name: "Boathouse", columns: 6, rows: 9, things: 1 }], pictures: 1, templates: 0, regionMap: false, notCleared: [], had: false }); assert.deepEqual((await away.ok("GET", B)).things, []);
  const got = await away.ok("POST", B + "/import?operationId=in", file); assert.equal((await away.ok("POST", B + "/import?operationId=in", file)).id, got.id);
  assert.deepEqual(await away.scene(got.id, board), await f.scene(id, board));
  assert.deepEqual(Buffer.from(await (await fetch(away.base + B + "/" + got.id + "/assets/" + DIGEST.slice(7), { headers: { "x-screen": "page-0001" } })).arrayBuffer()), PLAN);
  const second = await away.ok("POST", B + "/import?operationId=in2&name=Another", file); assert.notEqual(second.id, got.id); assert.equal((await away.ok("GET", B)).things.length, 2);

  const wrong = async (change, says) => { const v = JSON.parse(file); change(v); const r = await away.ask("POST", B + "/import?check=1", Buffer.from(JSON.stringify(v))); assert.equal(r.status, 422, says); assert.match(r.body.error.message, says); };
  const picture = "pictures/" + DIGEST.slice(7) + ".png", drawing = "boards/" + id + "-" + board + ".json";
  await wrong(v => { v.format = "other"; }, /not a map saved by the Map Builder/); await wrong(v => { v.schemaVersion = 2; }, /newer version/);
  await wrong(v => { delete v.files[picture]; }, /missing/); await wrong(v => { v.files[picture] = file.toString("base64"); }, /not the one that was saved/); await wrong(v => { v.files["extra.json"] = {}; }, /belongs to no room/);
  await wrong(v => { v.files[drawing].entities[0].b = [1e9, 0]; }, /cannot be used/); await wrong(v => { v.files["atlas.json"].projects = []; }, /0 maps/); await wrong(v => { v.files["__proto__/x"] = 1; }, /belongs to no room/);
  assert.equal((await away.ask("POST", B + "/import?check=1", Buffer.from("PK\u0003\u0004"))).status, 422); assert.equal((await away.ok("GET", B)).things.length, 2);
  assert.throws(() => MapFile.read(Buffer.from("[]")), /not a map/);
});

test("added to the game that is open, to one that waits and to a campaign, and taken back to work on", { timeout: 120000 }, async t => {
  const f = await host(t), { id, board } = await f.map("Harbor"), pictures = { [board]: PLAN.toString("base64") };
  const campaign = (await f.ok("POST", "/api/library/campaigns", { title: "Harbor Tales" })).ref, game = async (name, key, of = shipped) => { const g = await f.ok("POST", "/api/games", { campaign: of, name }, key ? { "x-game-key": key } : {}); return { id: g.game.id, key: g.dmKey }; };
  const shipped = (await f.ok("GET", "/api/library/campaigns")).find(c => c.kind !== "custom").ref; assert.equal((await f.ask("POST", B + "/" + id + "/add", { operationId: "no", campaign: shipped, pictures })).body.error.code, "READ_ONLY_CAMPAIGN");
  const first = await game("Monday"), second = await game("Tuesday", first.key), keys = { "x-game-key": first.key + "," + second.key };

  // the open game has the room as one of its maps at once; the same request again adds nothing
  const there = await f.ok("POST", B + "/" + id + "/add", { operationId: "add", game: second.id, pictures }, keys); assert.deepEqual(there, { game: second.id, waits: false, maps: ["Boathouse"] });
  assert.deepEqual(await f.ok("POST", B + "/" + id + "/add", { operationId: "add", game: second.id, pictures }, keys), there);
  const dm = await f.screen("dm", "Ada", "&gamekey=" + encodeURIComponent(second.key)), as = { "x-connection": dm.id }, projects = async () => (await f.ok("GET", "/api/map-projects", undefined, as)).projects;
  assert.deepEqual((await projects()).map(p => [p.name, p.boards.length]), [["Harbor", 1]]); assert.equal(fs.readdirSync(path.join(f.data, "games", second.id, "map-uploads")).length, 1);
  // what is changed there stays there, and can be taken out again
  const [mine] = await projects(); await f.ok("POST", "/api/map-projects/" + mine.id + "/commands", { operationId: "w", expectedRevision: 0, boardId: board, commands: [wall("w9", 6)] }, as); assert.equal((await f.scene(id, board)).entities.length, 1);

  // one that is not open gets the drawing, without its DM's key nothing
  const refused = await f.ask("POST", B + "/" + id + "/add", { operationId: "later", game: first.id }); assert.deepEqual([refused.status, refused.body.error.code], [403, "DM_KEY_REQUIRED"]);
  assert.deepEqual(await f.ok("POST", B + "/" + id + "/add", { operationId: "later", game: first.id, pictures }, keys), { game: first.id, waits: true, maps: [] });
  assert.equal((await f.ok("POST", B + "/" + id + "/add", { operationId: "later", game: first.id, pictures }, keys)).waits, true);

  // the campaign has the map, its walls and the drawing in its next version
  const put = () => f.ok("POST", B + "/" + id + "/add", { operationId: "camp", campaign, pictures }, keys), done = await put(); assert.deepEqual([done.maps, done.templateVersion], [["Boathouse"], 1]); assert.equal((await put()).templateVersion, 1);
  const again = await f.ok("POST", B + "/" + id + "/add", { operationId: "camp2", campaign, pictures }, keys); assert.deepEqual([again.maps, again.templateVersion], [["Boathouse 2"], 2]);
  const dir = path.join(f.data, "campaigns", "custom", "harbor-tales"); assert.deepEqual(fs.readdirSync(path.join(dir, "Lairs", "images")).filter(n => /^Boathouse/.test(n)).sort(), ["Boathouse 2 map.png", "Boathouse map.png"]); assert.deepEqual(fs.readdirSync(path.dirname(dir)), ["harbor-tales"]);
  assert.equal((await f.ask("POST", B + "/" + id + "/add", { operationId: "x", campaign, pictures })).body.error.code, "DM_KEY_REQUIRED");
  assert.equal((await f.ask("POST", B + "/" + id + "/add", { operationId: "y", campaign, pictures: {} }, keys)).body.error.code, "NO_PICTURE");

  const sources = (await f.ok("GET", B + "/sources", undefined, keys)).sources; assert.deepEqual(sources.map(s => [s.name, s.maps.map(m => m.name)]), [["Tuesday", ["Harbor"]], ["Monday", ["Harbor"]], ["Harbor Tales", ["Harbor", "Harbor"]]].sort((a, b) => sources.findIndex(s => s.name === a[0]) - sources.findIndex(s => s.name === b[0])));
  assert.deepEqual((await f.ok("GET", B + "/sources")).sources.map(s => s.name), ["Harbor Tales"]);
  const back = await f.ok("POST", B + "/take", { game: second.id, map: mine.id, operationId: "back", name: "Harbor from Tuesday" }, keys); assert.equal((await f.scene(back.id, board)).entities.length, 2);
  const c = sources.find(s => s.campaign), from = await f.ok("POST", B + "/take", { campaign, map: c.maps[0].id, operationId: "back2", name: "Harbor of the tales" }, keys); assert.equal((await f.scene(from.id, board)).entities.length, 1);

  // a new game of the campaign plays on the room and can go on drawing it; what its DM deletes there does not come back
  dm.close?.(); const third = await game("Wednesday", second.key, campaign), dm3 = await f.screen("dm", "Ada", "&gamekey=" + encodeURIComponent(third.key)), as3 = { "x-connection": dm3.id }, there3 = async () => (await f.ok("GET", "/api/map-projects", undefined, as3)).projects;
  const drawn = await there3(); assert.equal(drawn.length, 2); assert.match((await f.ok("GET", "/api/map-projects/" + drawn[0].id + "/boards/" + board + "/draft", undefined, as3)).published.url, /^\/content\/Lairs\/images\/Boathouse/);
  await f.ok("DELETE", "/api/map-projects/" + drawn[0].id, undefined, as3); assert.equal((await there3()).length, 1);
  if (!DATABASE) { const kept = fs.readdirSync(path.join(f.data, "atlas")).filter(n => n.startsWith("map-")).map(n => JSON.parse(fs.readFileSync(path.join(f.data, "atlas", n, "project.json")))).filter(p => p.gameId === third.id); assert.deepEqual(kept.map(p => !!p.removed).sort(), [false, true]); }
});

test("a campaign with an open Create session is not changed under it, and a room that cannot be played is named", async t => {
  const f = await host(t), { id, board } = await f.map("Harbor"), pictures = { [board]: PLAN.toString("base64") }, campaign = (await f.ok("POST", "/api/library/campaigns", { title: "Tales" })).ref;
  const g = await f.ok("POST", "/api/games", { campaign, mode: "authoring" }), keys = { "x-game-key": g.dmKey }, add = extra => f.ask("POST", B + "/" + id + "/add", { operationId: "add", pictures, ...extra }, keys);
  assert.equal((await add({ campaign })).body.error.code, "CREATE_SESSION_OPEN"); assert.equal((await add({ game: g.game.id })).status, 200);
  assert.equal((await add({ campaign, game: g.game.id })).status, 400); assert.equal((await add({ game: "g-0000000000" })).status, 404);
  const empty = await f.ok("POST", B, { operationId: "e", name: "Empty" }); assert.equal((await f.ask("POST", B + "/" + empty.id + "/add", { operationId: "z", game: g.game.id }, keys)).body.error.code, "NO_ROOMS");
});

test("only whoever may use the DM's dashboard", async t => {
  const f = await host(t, { DM_PASSPHRASE: "open sesame" }), key = { "x-dm-key": "open sesame" };
  for (const [method, p] of [["GET", B], ["POST", B], ["GET", B + "/sources"], ["POST", B + "/take"], ["POST", B + "/import"], ["GET", B + "/map-1/file"], ["POST", B + "/map-1/add"], ["DELETE", B + "/map-1"], ["GET", "/api/v1/builder/map"]]) assert.equal((await f.ask(method, p, method === "POST" ? {} : undefined)).status, 403, method + " " + p);
  assert.equal((await f.ask("GET", B, undefined, key)).status, 200); assert.equal((await f.ask("GET", B, undefined, { ...key, "x-screen": "" })).status, 400);
  const player = await f.screen("player", "Bo"); assert.equal((await f.ask("GET", B, undefined, { ...key, "x-connection": player.id })).status, 403);
  const off = await host(t, { MAP_BUILDER: "0" }); assert.equal((await off.ask("GET", B)).status, 404);
});

test("the page is made of files that are there, and is offered only where the map builder is on", async t => {
  const dir = path.join(__dirname, "..", "client"), html = fs.readFileSync(path.join(dir, "maps.html"), "utf8"), f = await host(t);
  const parts = [...html.matchAll(/<(?:script src|link rel="stylesheet" href)="([^"]+)"/g)].map(m => m[1]); assert.ok(parts.length > 20);
  for (const p of parts) assert.equal((await fetch(new URL(p, f.base + "/maps.html"))).status, 200, p);
  // what the region map page asks other files for is loaded before it: without region-map.js it stopped as soon as a place was there
  for (const n of ["region-map.js", "/engine/atlas.js"]) assert.ok(parts.includes(n) && parts.indexOf(n) < parts.indexOf("region-builder.js"), n);
  assert.match(fs.readFileSync(path.join(dir, "index.html"), "utf8"), /<p[^>]*id="toMaps" hidden><a href="maps.html">/);
  assert.equal((await f.ok("GET", "/api/games/running")).mapBuilder, true);
  const off = await apiFixture(t, { env: { MAP_BUILDER: "0" } }); assert.equal((await (await off.get("/api/games/running")).json()).mapBuilder, undefined);
  assert.equal((await fetch(off.base + B, { headers: { "x-screen": "page-0001" } })).status, 404);
});

test("a map that waited for a game is played in it once the game is opened, and the same name gets a number", async t => {
  const f = await host(t), { id, board } = await f.map("Harbor"), pictures = { [board]: PLAN.toString("base64") }, shipped = (await f.ok("GET", "/api/library/campaigns")).find(c => c.kind !== "custom").ref;
  const first = await f.ok("POST", "/api/games", { campaign: shipped, name: "Monday" }), second = await f.ok("POST", "/api/games", { campaign: shipped, name: "Tuesday" }, { "x-game-key": first.dmKey }), keys = { "x-game-key": first.dmKey + "," + second.dmKey };
  assert.equal((await f.ask("POST", B + "/" + id + "/add", { operationId: "none", game: first.game.id, pictures: {} }, keys)).body.error.code, "NO_PICTURE");
  for (const operationId of ["one", "one", "two"]) assert.equal((await f.ok("POST", B + "/" + id + "/add", { operationId, game: first.game.id, pictures }, keys)).waits, true);
  const folder = path.join(f.data, "games", first.game.id, "map-uploads"), maps = () => fs.existsSync(folder) ? fs.readdirSync(folder).filter(n => /Boathouse/.test(n)).map(n => n.replace(/^[0-9a-f]+-/, "")).sort() : []; assert.deepEqual(maps(), []);
  const open = g => f.ok("POST", "/api/games/" + g.game.id + "/resume", {}, keys);
  await open(first); if (DATABASE) await until("both rooms are in the game", () => maps().length === 2); assert.deepEqual(maps(), ["Boathouse 2.png", "Boathouse.png"]);
  await open(second); await open(first); assert.deepEqual(maps(), ["Boathouse 2.png", "Boathouse.png"], "once only");
  const dm = await f.screen("dm", "Ada", "&gamekey=" + encodeURIComponent(first.dmKey)), as = { "x-connection": dm.id }, { projects } = await f.ok("GET", "/api/map-projects", undefined, as);
  const project = projects[0], draft = await f.ok("GET", "/api/map-projects/" + project.id + "/boards/" + board + "/draft", undefined, as); assert.equal(draft.published.current ?? true, true); assert.ok(draft.published);
  // with a wall in it: the game sees by the drawing
  assert.equal(fs.readdirSync(path.join(f.data, "games", first.game.id, "map-configs")).length, 2);
});
