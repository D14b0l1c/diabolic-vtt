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
  assert.equal((await g.publish({ replace: url, overwrite: "1" })).status, 400);
  // the DM's yes is for what was asked about: a change after the question is asked about again
  const seen = async () => (await g.publish({ replace: url })).body.error.seen, early = await seen(); await g.save(c => { c.vision.walls.push({ a: { x: .1, y: .1 }, b: { x: .3, y: .1 } }); }); const again = await g.publish({ replace: url, overwrite: early });
  assert.deepEqual([again.status, again.code], [409, "CHANGED_IN_GAME"]); assert.notEqual(again.body.error.seen, early); assert.equal((await g.config()).configuration.vision.walls.length, 3); was.splice(0, 2, ...g.files()); const yes = await seen(); assert.equal(yes, again.body.error.seen);
  // the disk fails on the way: a folder stands where the list of drawn rooms is written
  const list = path.join(g.f.data, "map-releases.json"), text = fs.readFileSync(list); fs.rmSync(list); fs.mkdirSync(list);
  const failed = await g.publish({ replace: url, overwrite: yes }); assert.equal(failed.status, 500, JSON.stringify(failed.body)); fs.rmdirSync(list); fs.writeFileSync(list, text);
  assert.deepEqual(g.files(), was); assert.equal((await g.config()).configuration.vision.ambient, "bright"); assert.deepEqual(await g.picture(), png(200, 200, 91));
  assert.equal((await g.publish({ replace: url, overwrite: yes })).status, 200); assert.equal((await g.config()).configuration.vision.ambient, "dark");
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

test("an update, a DM's wall edit, a door, a move and a fight at the same moment: nothing that was answered is lost", { timeout: 240000 }, async t => {
  const g = await table(t), { f, url, as } = g; await f.action({ type: "map", url }); await g.draw(add({ id: "lamp", kind: "light", at: [3.5 * T, 4.5 * T], brightFt: 20, dimFt: 40 })); assert.equal((await g.publish({ replace: url })).status, 200); // a door in the dark is not offered
  const post = async (p, body, h = as) => { const r = await f.post(p, body, h); return { status: r.status, text: await r.text() }; }, act = (a, h) => post("/api/action", { who: "Test DM", role: "dm", ...a }, h);
  const state = async () => { const r = await (await f.get("/api/v1/game/state?view=dm", as)).json(); return r.state || r; };
  assert.ok((await act({ type: "sheet", owner: "Brin", sheet: { id: "hero-brin", name: "Brin", level: 3, hp: 20, hpMax: 20, ac: 14, speed: 30, abil: {} } })).status < 300); await act({ type: "place", id: "hero-brin" }); const player = await f.screen("player", "Brin", "&hero=hero-brin");
  const token = async () => (await state()).tokens.find(x => x.map === url && x.kind === "player"), id = (await until("the hero stands there", token)).id; await act({ type: "initRoll", map: url });
  await act({ type: "move", id, x: .45, y: .45 }); // beside the door
  let rounds = { updated: 0, refused: 0, edited: 0, stale: 0 }, last = null, pressed = 0, opened = 0;
  for (let i = 0; i < 40; i++) {
    await g.draw(...(i ? [{ type: "removeEntity", id: "x" + (i - 1) }] : []), wall("x" + i, [0, 1 + i % 8], [5, 1 + i % 8]));
    // what the DM of another screen has open: the setup as it is now, with one more wall
    const { configuration: c, revision } = await g.config(), y = (i + 1) / 100, want = c.vision.doors[0].state === "open" ? "closed" : "open", bytes = png(200, 200, 100 + i), was = await g.picture(), stand = i % 4 < 2 ? .45 : .35; c.vision.walls.push({ a: { x: .6, y }, b: { x: .9, y } });
    await new Promise(r => setTimeout(r, 60)); const mark = player.messages.map(m => (m.type === "playerDoorMarkers" ? m : m.state || {}).markers || ((m.state || m).playerDoors || {}).markers).filter(Boolean).at(-1), byPlayer = i % 2 && mark && mark[0];
    const door = async () => { // the player's press on the door; or the DM's, which saves the setup of that moment with the door the other way
      if (byPlayer) { pressed++; return act({ type: "playerDoor", who: "Brin", role: "player", connection: player.id, map: url, handle: mark[0].handle, tokenId: mark[0].tokenId || id, state: want }, { "x-connection": player.id }); }
      const now = await g.config(); now.configuration.vision.doors[0].state = want; return post("/api/map-configuration", { type: "save", url, revision: now.revision, configuration: now.configuration });
    };
    const all = [() => g.publish({ replace: url, operationId: "race" + i }, bytes), () => post("/api/map-configuration", { type: "save", url, revision, configuration: c }), door, () => act({ type: "move", id, x: .45, y: stand }), () => act({ type: "initNext", map: url }), () => act({ type: "chat", text: "round " + i })];
    const order = all.map((_, n) => (n + i) % all.length), out = []; await Promise.all(order.map(async n => { if (i % 3) await new Promise(r => setTimeout(r, (n * 7 + i) % 5)); out[n] = await all[n](); }));
    const [up, edit, press, move, , chat] = out, now = (await g.config()).configuration, has = now.vision.walls.some(w => w.a.y === y && w.a.x === .6), drawn = now.vision.walls.some(w => w.a.x === 0 && w.b.x === .5 && w.a.y === (1 + i % 8) / 10), at = JSON.stringify([i, up.status, up.code, edit, press]).slice(0, 400);
    assert.ok([200, 409].includes(up.status), at); assert.ok([200, 409].includes(edit.status), at); assert.equal(up.status === 200 && edit.status === 200, false, "both were told that theirs is in the game: " + at);
    assert.equal(has, edit.status === 200, "the wall edit is there when it was answered: " + at); assert.deepEqual(await g.picture(), up.status === 200 ? bytes : was, at); if (up.status === 200) assert.ok(drawn, "the walls are the picture's: " + at); else assert.equal(up.code, "CHANGED_IN_GAME", at);
    if (byPlayer && press.status < 300 && now.vision.doors[0].state === want) opened++;
    if (press.status === 200 && !byPlayer) assert.equal(now.vision.doors[0].state, want, "the door that was pressed: " + at);
    if (move.status < 300) assert.ok(Math.abs((await token()).y - stand) < .051, "the move: " + at + JSON.stringify(await token())); assert.ok(chat.status < 300);
    rounds.updated += up.status === 200; rounds.refused += up.status === 409; rounds.edited += edit.status === 200; rounds.stale += edit.status === 409;
    if (up.status === 409) { const r = await g.publish({ replace: url, overwrite: up.body.error.seen, operationId: "yes" + i }, bytes); assert.equal(r.status, 200, JSON.stringify(r.body)); }
    last = bytes;
  }
  t.diagnostic(JSON.stringify({ ...rounds, pressed, opened })); assert.ok(opened, "a player's press on the door was among them"); assert.ok(rounds.updated && rounds.refused, "both orders came up: " + JSON.stringify(rounds));
  const s = await state(); assert.ok(s.init[url].order.length, "the fight goes on"); assert.equal(s.map, url); assert.deepEqual(await g.picture(), last); assert.ok(player.messages.length);
});

test("an earlier drawing comes back into the game by Undo on the drawing page and another update", async t => {
  const g = await table(t), { url, f, as } = g, before = (await g.config()).configuration; await g.draw(wall("w2", [0, 7], [5, 7])); assert.equal((await g.publish({ replace: url })).status, 200);
  const at = (await (await f.get("/api/map-projects", as)).json()).projects[0], undo = await f.post("/api/map-projects/" + at.id + "/commands", { operationId: "undo", expectedRevision: 2, boardId: at.boards[0].id, commands: [{ type: "undo" }] }, as); assert.equal(undo.status, 200, await undo.text());
  assert.equal((await g.publish({ replace: url, expectedRevision: 3 }, png(200, 200, 91))).status, 200); assert.deepEqual((await g.config()).configuration, before); assert.deepEqual(await g.picture(), png(200, 200, 91));
});

test("after an update: a backup's drawings, and a room setups file with walls made in the game", async t => {
  const g = await table(t), { url, f, as } = g, first = (await g.config()).configuration, json = async r => { const text = await r.text(); assert.ok(r.ok, text); return JSON.parse(text); };
  await g.save(c => { c.vision.walls.push({ a: { x: .1, y: .1 }, b: { x: .3, y: .1 } }); }); const byHand = (await g.config()).configuration, file = await (await f.get("/api/map-setups/export", as)).text(), backup = await json(await f.post("/api/v1/game/backups", {}, as));
  await g.draw(wall("w2", [0, 7], [5, 7])); const seen = (await g.publish({ replace: url })).body.error.seen; assert.equal((await g.publish({ replace: url, overwrite: seen })).status, 200); assert.notDeepEqual((await g.config()).configuration, byHand);
  // the walls made by hand, from the file: over the picture that is there now
  await json(await fetch(f.base + "/api/map-setups/import?step=apply", { method: "POST", headers: as, body: file })); assert.deepEqual((await g.config()).configuration.vision, byHand.vision);
  // the backup leaves the map as it is; with its drawings, an update brings the earlier room
  const pic = await g.picture(); await json(await f.post("/api/v1/game/backups/" + encodeURIComponent(backup.id) + "/restore?drawings=yes", {}, as)); assert.deepEqual(await g.picture(), pic);
  const dm = await f.screen("dm", "Test DM"); as["x-connection"] = dm.id; const d = await g.draft(); assert.equal(d.scene.entities.length, 2, "the drawing of then"); assert.equal(d.published.there, true);
  const q = { replace: url, expectedRevision: d.revision }, ask = await g.publish(q, png(200, 200, 91)); assert.equal(ask.code, "CHANGED_IN_GAME"); assert.equal((await g.publish({ ...q, overwrite: ask.body.error.seen }, png(200, 200, 91))).status, 200); assert.deepEqual((await g.config()).configuration, first);
});

test("the server is killed while all of it goes on: the room is whole, and a wall edit that was answered is there", { timeout: 240000 }, async t => {
  const g = await table(t), { f, url, as } = g, count = { old: 0, new: 0 }; let was = await g.picture();
  for (let i = 0; i < 16; i++) {
    await g.draw(...(i ? [{ type: "removeEntity", id: "x" + (i - 1) }] : []), wall("x" + i, [0, 1 + i % 8], [5, 1 + i % 8]));
    const { configuration: c, revision } = await g.config(), y = (i + 1) / 100, bytes = png(200, 200, 100 + i), kept = c.vision.walls.length; c.vision.walls.push({ a: { x: .6, y }, b: { x: .9, y } }); const nothing = () => null, busy = [];
    const up = g.publish({ replace: url, operationId: "race" + i }, bytes).catch(nothing), edit = i % 3 ? new Promise(r => setTimeout(r, i % 5)).then(() => f.post("/api/map-configuration", { type: "save", url, revision, configuration: c }, as)).then(r => r.status, nothing) : null;
    for (let n = 0; n < 12; n++) busy.push(f.post("/api/action", { who: "Test DM", role: "dm", type: "chat", text: "round " + i + "." + n }, as).catch(nothing));
    await new Promise(r => setTimeout(r, i * 2)); const child = f.s.child, gone = new Promise(r => child.once("exit", r)); child.kill("SIGKILL"); await gone; const [told, saved] = await Promise.all([up, edit, ...busy]); await f.s.stop(); await f.s.start(); as["x-connection"] = (await f.screen("dm", "Test DM")).id;
    const now = (await g.config()).configuration, picture = await g.picture(), fresh = picture.equals(bytes), has = now.vision.walls.some(w => w.a.y === y && w.a.x === .6), drawn = now.vision.walls.some(w => w.a.x === 0 && w.b.x === .5 && w.a.y === (1 + i % 8) / 10), at = JSON.stringify([i, told && told.status, saved, now.vision.walls.length, kept]);
    assert.ok(fresh || picture.equals(was), "one picture or the other: " + at); assert.equal(fresh, drawn, "walls and picture are of one time: " + at); if (told && told.status === 200) assert.ok(fresh, at); if (saved === 200) assert.ok(has, at); assert.ok(!(fresh && has), at);
    count[fresh ? "new" : "old"]++; if (!fresh) { let r = await g.publish({ replace: url, operationId: "race" + i }, bytes); assert.equal(r.code || 200, has ? "CHANGED_IN_GAME" : 200, at); if (has) r = await g.publish({ replace: url, operationId: "race" + i, overwrite: r.body.error.seen }, bytes); assert.equal(r.status, 200, JSON.stringify(r.body)); }
    was = bytes;
  }
  t.diagnostic(JSON.stringify(count));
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
  const asked = await put("four", { there: "update", ...all }); assert.equal(asked.code, "CHANGED_IN_GAME"); assert.equal((await put("four", { there: "update", overwrite: true, ...all })).status, 400);
  await ok("POST", "/api/map-projects/" + at.projectId + "/commands", { operationId: "g2", expectedRevision: at.revision + 1, boardId: board, commands: [wall("w8", [0, 1], [5, 1])] }, as); const more2 = await put("four", { there: "update", overwrite: asked.body.error.seen, ...all }); assert.equal(more2.code, "CHANGED_IN_GAME", "drawn on once more since the question");
  assert.equal((await put("four", { there: "update", overwrite: more2.body.error.seen, ...all })).status, 200);
  assert.ok((await ok("GET", "/api/map-projects/" + at.projectId + "/boards/" + board + "/draft", undefined, as)).scene.entities.some(e => e.id === "w4"));
  assert.equal((await put("later", all, first)).body.waits, true); assert.equal((await put("later2", { there: "ask", ...all }, first)).code, "ALREADY_THERE"); assert.equal((await put("later2", { there: "update", ...all }, first)).code, "NOT_OPEN");
  assert.equal((await put("bad", { there: "maybe", ...all })).status, 400);

  // the room that came with the campaign: the game has its own copy of that picture, the campaign keeps the old one
  const theirs = scenes.find(s => s.published && s.published.url.startsWith("/content/")); assert.ok(theirs, "the campaign's room is one of the drawings"); const library = path.join(f.data, "campaigns", "custom", "tales", "Lairs", "images", "Pier map.png"), before = fs.readFileSync(library);
  await ok("POST", "/api/map-projects/" + theirs.projectId + "/commands", { operationId: "t", expectedRevision: theirs.revision, boardId: board, commands: [wall("w5", [0, 5], [5, 5])] }, as);
  const r = await fetch(f.base + "/api/map-projects/" + theirs.projectId + "/publish?" + new URLSearchParams({ operationId: "up", boardId: board, expectedRevision: theirs.revision + 1, replace: theirs.published.url }), { method: "POST", body: png(200, 200, 33), headers: as });
  assert.equal(r.status, 200, await r.clone().text()); assert.deepEqual(fs.readFileSync(library), before); assert.deepEqual(Buffer.from(await (await fetch(f.base + theirs.published.url, { headers: as })).arrayBuffer()), png(200, 200, 33));
});
