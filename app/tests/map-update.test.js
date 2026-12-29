// Run from repository root: node --test app/tests/map-update.test.js
// A room of the game takes the newer drawing of it (docs/map-publishing.md, "Bringing a change into the game"): the same map at the
// same address, with everything on it; what play or the DM changed there is kept or asked about; a refusal or a failure leaves it as it was.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const Geometry = require("../engine/scene-geometry.js");
const MapUpdate = require("../engine/map-update.js");
const { apiFixture, until } = require("./api-test-kit.js");

const T = Geometry.TICKS, STARTER = path.join(__dirname, "..", "..", "VTT Engine", "Starter Campaign"), LIB = "/api/builder/map";
const add = entity => ({ type: "addEntity", entity: { layerId: "structure", ...entity } });
const wall = (id, a, b) => add({ id, kind: "wall", a: a.map(n => n * T), b: b.map(n => n * T) }), door = (id, more = {}) => add({ id, kind: "opening", parentId: "w1", offsetTicks: 4 * T, widthTicks: T, type: "door", ...more });
const ROOM = [wall("w1", [5, 0], [5, 10]), door("d1")];
function png(width, height, shade = 90) { // a whole PNG of one colour
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), head = Buffer.alloc(4), end = Buffer.alloc(4); head.writeUInt32BE(data.length); end.writeUInt32BE(zlib.crc32 ? zlib.crc32(body) >>> 0 : 0); return Buffer.concat([head, body, end]); };
  const size = Buffer.alloc(13), row = Buffer.alloc(width + 1, shade); size.writeUInt32BE(width, 0); size.writeUInt32BE(height, 4); size[8] = 8; row[0] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", size), chunk("IDAT", zlib.deflateSync(Buffer.concat(Array(height).fill(row)))), chunk("IEND", Buffer.alloc(0))]);
}
const GRID = { columns: 10, rows: 10, feetPerSquare: 5, pixelsPerSquare: 20 };

test("what of a setup is play, and what was changed by hand", () => {
  const setup = (state, more = {}) => ({ version: 1, map: "/a.png", vision: { ambient: "dark", walls: [{ a: [0, 0], b: [1, 1] }], doors: [{ a: [0, 0], b: [0, 1], state, ...more }], windows: [], lights: [] }, doorIds: ["d1"], lightIds: [] });
  const had = MapUpdate.marks(setup("closed")); assert.deepEqual(had.doors, { d1: "closed" });
  assert.equal(MapUpdate.changed(setup("open", { secret: true }), had), false, "a door is played"); assert.equal(MapUpdate.changed({ ...setup("open"), regions: [{ id: "r" }], map: "/b.png" }, had), false);
  const other = setup("closed"); other.vision.walls = []; assert.equal(MapUpdate.changed(other, had), true); assert.equal(MapUpdate.changed(setup("closed"), undefined), true, "of an earlier version: nobody knows");
  const kept = (next, now, was = had) => { const d = MapUpdate.keepPlay(next, now, was).vision.doors[0]; return [d.state, !!d.locked, !!d.secret]; };
  assert.deepEqual(kept(setup("closed"), setup("open")), ["open", false, false]); assert.deepEqual(kept(setup("closed", { locked: true }), setup("open")), ["closed", true, false], "the drawing locks it now");
  assert.deepEqual(kept(setup("closed"), setup("closed", { locked: true, secret: true })), ["closed", true, true]); assert.deepEqual(MapUpdate.keepPlay(setup("closed"), { ...setup("open"), regions: [{ id: "r" }] }, had).regions, [{ id: "r" }]);
  const fresh = setup("closed"); fresh.doorIds = ["d2"]; assert.deepEqual(kept(fresh, setup("open")), ["closed", false, false]);
});

// a DM's screen with a drawn room in the game: { publish, draw, config, save, files, url }
async function table(t, env = {}) {
  const f = await apiFixture(t, { env: Object.assign(env, { MAP_BUILDER: "1" }) }), dm = await f.screen("dm", "Test DM"), as = { "x-connection": dm.id }; let revision = 0, n = 0;
  const say = async r => { const text = await r.text(); let body = text; try { body = JSON.parse(text); } catch {} return { status: r.status, code: body && body.error && body.error.code, body }; }, post = async (p, b) => say(await f.post(p, b, as));
  const { body: { id: project } } = await post("/api/map-projects", { operationId: "p", name: "Harbor" }), P = "/api/map-projects/" + project, { body: { id: board } } = await post(P + "/boards", { operationId: "b", name: "Vault", ambient: "dark", grid: GRID });
  const draw = async (...commands) => { const r = await post(P + "/commands", { operationId: "c" + ++n, expectedRevision: revision, boardId: board, commands }); assert.equal(r.status, 200, JSON.stringify(r.body)); revision++; };
  const publish = async (q = {}, bytes = png(200, 200, 90 + revision)) => say(await fetch(f.base + P + "/publish?" + new URLSearchParams({ operationId: "p" + ++n, boardId: board, expectedRevision: revision, ...q }), { method: "POST", body: bytes, headers: as }));
  await draw(...ROOM); const first = await publish(); assert.equal(first.status, 200, JSON.stringify(first.body)); const { url } = first.body;
  const config = async (at = url) => (await say(await f.get("/api/map-configuration?map=" + encodeURIComponent(at), as))).body, save = async (change, at = url) => { const { configuration, revision: rev } = await config(at); change(configuration); const r = await post("/api/map-configuration", { type: "save", url: at, revision: rev, configuration }); assert.equal(r.status, 200, JSON.stringify(r.body)); };
  const files = () => ["map-uploads", "map-configs"].map(d => { try { return fs.readdirSync(path.join(f.data, d)).sort().map(n => n + fs.readFileSync(path.join(f.data, d, n), "latin1").length); } catch { return []; } });
  const catalog = async who => (await (await f.get("/api/catalog", who)).json()).maps, draft = async () => (await say(await f.get(P + "/boards/" + board + "/draft", as))).body;
  return { f, dm, as, draw, publish, config, save, files, url, first: first.body, draft, catalog, picture: async () => Buffer.from(await (await fetch(f.base + url)).arrayBuffer()) };
}

test("the map in the game takes the new drawing: the same address, heroes and doors as they were", { timeout: 120000 }, async t => {
  const g = await table(t), { f, url } = g; const player = await f.screen("player", "Brin"); await f.action({ type: "map", url });
  assert.equal((await g.draft()).published.there, true);
  await g.save(c => { c.vision.doors[0].state = "open"; }); // played: the door is open
  await g.draw(wall("w2", [0, 7], [5, 7]));
  const r = await g.publish({ replace: url }); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.deepEqual([r.body.url, r.body.name, r.body.version], [url, "Vault", 2]);
  const { configuration: c } = await g.config(); assert.equal(c.vision.walls.length > (g.first ? 1 : 0), true); assert.equal(c.vision.doors[0].state, "open", "the door the heroes opened stays open");
  assert.deepEqual(await g.picture(), png(200, 200, 92)); assert.equal(g.files()[0].length, 1, "no second map");
  await until("the player's screen hears of the new picture", () => JSON.stringify(player.messages).includes('"pic":1')); assert.equal((await f.screen("player", "Ada")).hello.state.map, url);
  assert.ok(!/w2|"d1"/.test(JSON.stringify(player.messages)));
  // the same request again changes nothing; back to the first drawing; and as a new map after all
  const q = { replace: url, operationId: "again" }; await g.draw({ type: "removeEntity", id: "w2" }); const one = await g.publish(q), two = await g.publish(q); assert.deepEqual(two.body, { ...one.body, repeated: true }, JSON.stringify(two.body));
  await g.draw(wall("w3", [5, 3], [10, 3])); const fresh = await g.publish(); assert.notEqual(fresh.body.url, url); assert.equal(g.files()[0].length, 2);
  // drawn as the first one was, and put in as a new map: the updated one is another room now
  assert.equal((await g.draft()).published.url, fresh.body.url);
  await f.s.stop(); await f.s.start(); const dm = await f.screen("dm", "Test DM"); assert.equal(dm.hello.state.map, url); assert.equal((await g.catalog({ "x-connection": dm.id })).find(m => m.url === url).pic, 2);
});

test("an older drawing put in anew is a map of its own when the one it made was updated since", async t => {
  const g = await table(t); await g.draw(wall("w2", [0, 7], [5, 7])); assert.equal((await g.publish({ replace: g.url })).status, 200);
  await g.draw({ type: "removeEntity", id: "w2" }); const old = await g.publish({}, png(200, 200, 91)); assert.equal(old.status, 200, JSON.stringify(old.body)); assert.notEqual(old.body.url, g.url); assert.equal(g.files()[0].length, 2);
});

test("walls changed in the game are asked about, and what does not fit is refused with nothing changed", { timeout: 120000 }, async t => {
  const g = await table(t), { url } = g; await g.save(c => { c.vision.ambient = "bright"; }); await g.draw(wall("w2", [0, 7], [5, 7]));
  const was = g.files(), refused = async (q, code, bytes) => { const r = await g.publish(q, bytes); assert.deepEqual([r.status, r.code], [409, code]); assert.deepEqual(g.files(), was); assert.equal((await g.config()).configuration.vision.ambient, "bright"); };
  await refused({ replace: url }, "CHANGED_IN_GAME"); await refused({ replace: "/map-uploads/other.png" }, "MAP_GONE");
  assert.equal((await g.publish({ replace: url, overwrite: "yes" })).status, 400);
  // the disk fails on the way: a folder stands where the list of drawn rooms is written
  const list = path.join(g.f.data, "map-releases.json"), text = fs.readFileSync(list); fs.rmSync(list); fs.mkdirSync(list);
  const failed = await g.publish({ replace: url, overwrite: "1" }); assert.equal(failed.status, 500, JSON.stringify(failed.body)); fs.rmdirSync(list); fs.writeFileSync(list, text);
  assert.deepEqual(g.files(), was); assert.equal((await g.config()).configuration.vision.ambient, "bright"); assert.deepEqual(await g.picture(), png(200, 200, 91));
  assert.equal((await g.publish({ replace: url, overwrite: "1" })).status, 200); assert.equal((await g.config()).configuration.vision.ambient, "dark");
  // the picture is of another kind (the page draws it as the game has it), or the map was deleted
  const manage = await g.f.post("/api/map-manage", { type: "delete", url }, g.as); assert.ok(manage.ok, await manage.text());
  assert.equal((await g.draft()).published.there, false); assert.equal((await g.publish({ replace: url })).code, "MAP_GONE");
});

test("a server killed in the middle of an update has the old room or the new one, and the same request then does it", { timeout: 180000 }, async t => {
  // the server ends itself, as a power cut would, just before (or after) it writes the file named in KILL
  const hook = path.join(fs.mkdtempSync(path.join(require("node:os").tmpdir(), "kill-")), "hook.js"); t.after(() => fs.rmSync(path.dirname(hook), { recursive: true, force: true }));
  fs.writeFileSync(hook, `const S = require(${JSON.stringify(path.join(__dirname, "..", "engine", "safe-write.js"))}), fs = require("node:fs"), [when, what] = (process.env.KILL || " ").split(" ");
    for (const name of ["replaceFile", "move"]) { const real = S[name]; S[name] = (...a) => { const hit = what && new RegExp(what).test(name === "move" ? a[1] : a[0]) && fs.existsSync(process.env.KILL_ON); if (hit && when === "before") process.kill(process.pid, "SIGKILL"); const r = real(...a); if (hit) process.kill(process.pid, "SIGKILL"); return r; }; }`);
  const env = { NODE_OPTIONS: ((process.env.NODE_OPTIONS || "") + " --require " + JSON.stringify(hook)).trim(), KILL: "", KILL_ON: hook + ".on" }, g = await table(t, env), { f, url } = g;
  await g.save(c => { c.vision.doors[0].state = "open"; }); let n = 0, as = g.as, before = await g.picture();
  for (const [kill, fresh] of [["before map-configs", false], ["after map-configs", false], ["after map-releases", false], ["before Vault.png$", false], ["after Vault.png$", true]]) {
    await f.s.stop(); env.KILL = kill; await f.s.start(); as = { "x-connection": (await f.screen("dm", "Test DM")).id }; Object.assign(g.as, as);
    await g.draw(...(n % 2 ? [{ type: "removeEntity", id: "w2" }] : [wall("w2", [0, 7], [5, 7])])); const walls = (await g.config()).configuration.vision.walls.length; n++;
    const picture = png(200, 200, 100 + n), q = { replace: url, operationId: "kill" + n }; fs.writeFileSync(env.KILL_ON, ""); await assert.rejects(g.publish(q, picture), kill); fs.rmSync(env.KILL_ON);
    env.KILL = ""; await f.s.stop(); await f.s.start(); Object.assign(g.as, { "x-connection": (await f.screen("dm", "Test DM")).id });
    assert.equal(fs.existsSync(path.join(f.data, MapUpdate.MARK)), false, kill); assert.deepEqual(await g.picture(), fresh ? picture : before, kill);
    assert.equal((await g.config()).configuration.vision.walls.length !== walls, fresh, kill + ": the walls are of the same time as the picture");
    const again = await g.publish(q, picture); assert.equal(again.status, 200, kill + ": " + JSON.stringify(again.body)); assert.deepEqual(await g.picture(), picture); const c = (await g.config()).configuration; assert.notEqual(c.vision.walls.length, walls); assert.equal(c.vision.doors[0].state, "open"); before = picture;
  }
});

test("a note that is late or damaged changes nothing", t => {
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "note-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); fs.mkdirSync(path.join(dir, "map-configs")); fs.mkdirSync(path.join(dir, "map-uploads"));
  const crypto = require("node:crypto"), url = "/map-uploads/a.png", picture = path.join(dir, "map-uploads", "a.png"), setup = path.join(dir, "map-configs", crypto.createHash("sha256").update(url).digest("hex") + ".json"), note = () => MapUpdate.begin(dir, { url, picture, old: Buffer.from("old"), was: null, next: "new", key: "a.png", record: null });
  fs.writeFileSync(picture, "old"); fs.writeFileSync(setup, "changed since"); note(); assert.equal(MapUpdate.settle(dir), false); assert.equal(fs.readFileSync(setup, "utf8"), "changed since");
  fs.writeFileSync(setup, "new"); note(); assert.equal(MapUpdate.settle(dir), true); assert.equal(fs.existsSync(setup), false, "there was none before"); assert.equal(MapUpdate.settle(dir), false);
  fs.writeFileSync(path.join(dir, MapUpdate.MARK), "{"); assert.equal(MapUpdate.settle(dir), false); assert.equal(fs.existsSync(path.join(dir, MapUpdate.MARK)), false);
});

for (const env of [{}, { BUILDERS: "1" }]) test("the Map Builder's own page updates the copy in the open game" + (env.BUILDERS ? ", with the maps in the database" : ""), { timeout: 120000 }, async t => {
  const f = await apiFixture(t, { env: { MAP_BUILDER: "1", ...env } }); fs.rmSync(f.content, { recursive: true, force: true }); fs.cpSync(STARTER, f.content, { recursive: true });
  const ask = async (method, p, body, headers = {}) => { const r = await fetch(f.base + p, { method, headers: { "x-screen": "page-0001", "content-type": "application/json", ...headers }, body: body && JSON.stringify(body) }), text = await r.text(); let out = text; try { out = JSON.parse(text); } catch {} return { status: r.status, code: out && out.error && out.error.code, body: out }; };
  const ok = async (...a) => { const r = await ask(...a); assert.ok(r.status < 300, a.slice(0, 2).join(" ") + ": " + JSON.stringify(r.body)); return r.body; };
  const { id } = await ok("POST", LIB, { operationId: "m", name: "Harbor" }), room = async (op, name) => (await ok("POST", LIB + "/" + id + "/boards", { operationId: op, name, grid: GRID })).id, board = await room("r", "Pier"); let revision = 0;
  const draw = async (...commands) => { await ok("POST", LIB + "/" + id + "/commands", { operationId: "c" + revision, expectedRevision: revision, boardId: board, commands }); revision++; };
  const pictures = (...ids) => Object.fromEntries(ids.map(b => [b, png(200, 200, 90 + revision).toString("base64")]));
  await draw(...ROOM); const campaign = (await ok("POST", "/api/library/campaigns", { title: "Tales" })).ref; await ok("POST", LIB + "/" + id + "/add", { operationId: "camp", campaign, pictures: pictures(board) });
  const game = async (name, key) => { const g = await ok("POST", "/api/games", { campaign, name }, key ? { "x-game-key": key } : {}); return { id: g.game.id, key: g.dmKey }; }, first = await game("Monday"), second = await game("Tuesday", first.key), keys = { "x-game-key": first.key + "," + second.key };
  const put = (operationId, more, on = second) => ask("POST", LIB + "/" + id + "/add", { operationId, game: on.id, pictures: pictures(board), ...more }, keys);
  assert.deepEqual((await put("one", { there: "ask" })).body.maps, ["Pier"], "a copy, as there is none of this map yet");
  const dm = await f.screen("dm", "Ada", "&gamekey=" + encodeURIComponent(second.key)), as = { "x-connection": dm.id }, mine = async () => (await ok("GET", "/api/map-projects", undefined, as)).projects.filter(p => p.name === "Harbor"), copies = (await mine()).length;
  const uploads = () => fs.readdirSync(path.join(f.data, "games", second.id, "map-uploads")), count = uploads().length;

  assert.equal((await put("one", { there: "ask" })).status, 200, "asked again after a lost answer"); await draw(wall("w2", [0, 7], [5, 7]));
  assert.equal((await put("two", { there: "ask" })).code, "ALREADY_THERE");
  const up = await put("two", { there: "update" }); assert.deepEqual([up.status, up.body.updated, up.body.maps], [200, true, ["Pier"]], JSON.stringify(up.body)); assert.deepEqual((await put("two", { there: "update" })).body, up.body);
  assert.equal(uploads().length, count); assert.equal((await mine()).length, copies);
  const p = (await mine()).map(p => p.id), scenes = []; for (const x of p) scenes.push((await ok("GET", "/api/map-projects/" + x + "/boards/" + board + "/draft", undefined, as))); const at = scenes.find(s => s.scene.entities.length === 3); assert.ok(at && at.published.there && at.published.revision === at.revision);
  const { configuration } = await ok("GET", "/api/map-configuration?map=" + encodeURIComponent(at.published.url), undefined, as); assert.ok(configuration.vision.walls.length >= 2);

  // a room more comes in beside it; drawn on in the game: asked about; a game that is not open: refused
  const yard = await room("r2", "Yard"), all = { pictures: pictures(board, yard) }; const more = await put("three", { there: "update", ...all }); assert.deepEqual(more.body.maps, ["Pier", "Yard"], JSON.stringify(more.body)); assert.equal(uploads().length, count + 1);
  await ok("POST", "/api/map-projects/" + at.projectId + "/commands", { operationId: "g", expectedRevision: at.revision, boardId: board, commands: [wall("w9", [0, 2], [5, 2])] }, as); await draw(wall("w4", [0, 4], [5, 4]));
  assert.equal((await put("four", { there: "update", ...all })).code, "CHANGED_IN_GAME"); assert.equal((await put("four", { there: "update", overwrite: true, ...all })).status, 200);
  assert.ok((await ok("GET", "/api/map-projects/" + at.projectId + "/boards/" + board + "/draft", undefined, as)).scene.entities.some(e => e.id === "w4"));
  assert.equal((await put("later", all, first)).body.waits, true); assert.equal((await put("later2", { there: "ask", ...all }, first)).code, "ALREADY_THERE"); assert.equal((await put("later2", { there: "update", ...all }, first)).code, "NOT_OPEN");
  assert.equal((await put("bad", { there: "maybe", ...all })).status, 400);

  // the room that came with the campaign: the game has its own copy of that picture, the campaign keeps the old one
  const theirs = scenes.find(s => s.published && s.published.url.startsWith("/content/")); assert.ok(theirs, "the campaign's room is one of the drawings"); const library = path.join(f.data, "campaigns", "custom", "tales", "Lairs", "images", "Pier map.png"), before = fs.readFileSync(library);
  await ok("POST", "/api/map-projects/" + theirs.projectId + "/commands", { operationId: "t", expectedRevision: theirs.revision, boardId: board, commands: [wall("w5", [0, 5], [5, 5])] }, as);
  const r = await fetch(f.base + "/api/map-projects/" + theirs.projectId + "/publish?" + new URLSearchParams({ operationId: "up", boardId: board, expectedRevision: theirs.revision + 1, replace: theirs.published.url }), { method: "POST", body: png(200, 200, 33), headers: as });
  assert.equal(r.status, 200, await r.clone().text()); assert.deepEqual(fs.readFileSync(library), before); assert.deepEqual(Buffer.from(await (await fetch(f.base + theirs.published.url, { headers: as })).arrayBuffer()), png(200, 200, 33));
});
