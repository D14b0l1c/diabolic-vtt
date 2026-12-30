// Run from repository root: node --test app/tests/map-recovery.test.js
// The power goes at every single write (docs/map-builder-release.md): while a room is put in the game, while a hero travels, and while a backup is made or put back. After each start the game is wholly as before or wholly as after, and the same
// request sent again finishes it once.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const Geometry = require("../engine/scene-geometry.js");
const { apiFixture, until } = require("./api-test-kit.js");

const T = Geometry.TICKS, P = "/api/map-projects", B = "/api/v1/game/backups";
function png(side) {
  const chunk = (type, data) => { const d = Buffer.concat([Buffer.from(type), data]), len = Buffer.alloc(4), crc = Buffer.alloc(4); len.writeUInt32BE(data.length); crc.writeUInt32BE(zlib.crc32 ? zlib.crc32(d) : 0); return Buffer.concat([len, d, crc]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(side, 0); head.writeUInt32BE(side, 4); head[8] = 8;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(Buffer.alloc((side + 1) * side))), chunk("IEND", Buffer.alloc(0))]);
}
const PICTURE = png(200), text = p => fs.readFileSync(p, "utf8"), json = p => JSON.parse(text(p));

// A server with two drawn rooms, and the drill: run(what, n) sends a request while the n-th write from then on kills the server.
async function table(t) {
  const order = {}, f = await apiFixture(t, { env: { MAP_BUILDER: "1", NODE_OPTIONS: "--require=" + JSON.stringify(path.join(__dirname, "kill-at-write.js").replaceAll("\\", "/")), get KILL_AT_WRITE() { return order.file || ""; } } });
  await f.s.stop(); order.file = path.join(f.root, "kill-now"); await f.s.start();
  const k = { f, order, dm: null, revision: {}, ids: {} };
  k.call = async (p, b, method) => { const h = { "x-connection": k.dm.id, "x-role": "dm", "x-name": "Test DM", "content-type": "application/json" }, r = method === "POST" || b !== undefined ? await f.post(p, b, h) : await f.get(p, h); return { status: r.status, body: r.status === 204 ? {} : await r.json() }; };
  k.good = async (...a) => { const r = await k.call(...a); assert.ok(r.status < 300, a[0] + " " + JSON.stringify(r.body)); return r.body; };
  k.enter = async () => { k.dm = await f.screen("dm", "Test DM"); }; await k.enter();
  k.base = P + "/" + (await k.good(P, { operationId: "p", name: "Coast" })).id;
  k.wall = async (name, x) => { k.revision[name] = (await k.good(k.base + "/commands", { operationId: "w" + name + x, expectedRevision: k.revision[name], boardId: k.ids[name], commands: [{ type: "addEntity", entity: { id: "wall-" + x, kind: "wall", layerId: "structure", a: [x * 100, 9 * T], b: [x * 100, 10 * T] } }] })).revision; };
  for (const name of ["Pier", "Reef"]) { k.ids[name] = (await k.good(k.base + "/boards", { operationId: name, name, grid: { columns: 10, rows: 10, feetPerSquare: 5, pixelsPerSquare: 20 } })).id; k.revision[name] = 0; }
  k.put = async (name, operationId) => { const r = await fetch(f.base + k.base + "/publish?" + new URLSearchParams({ operationId, boardId: k.ids[name], expectedRevision: k.revision[name] }), { method: "POST", body: PICTURE, headers: { "x-connection": k.dm.id } }), b = await r.json(); assert.equal(r.status, 200, JSON.stringify(b)); return b; };
  k.draft = name => k.good(k.base + "/boards/" + k.ids[name] + "/draft");
  // true: the server died on the way and is started again; false: it answered before its n-th write
  k.dies = async (n, ask) => {
    const child = f.s.child, gone = new Promise(done => child.once("exit", () => done(true))); await new Promise(r => setTimeout(r, 20)); fs.writeFileSync(order.file, String(n));
    let died = await Promise.race([gone, ask().then(() => false, () => gone)]); fs.rmSync(order.file);
    // the n-th write may have been a save of the game's own, just after the answer and before the order was taken back
    if (!died) died = await Promise.race([gone, new Promise(r => setTimeout(() => r(false), 200))]);
    if (!died) return false;
    await f.s.stop(); await f.s.start(); await k.enter(); return true;
  };
  return k;
}
const ATLAS = (ids, name) => ({ schemaVersion: 1, places: [], regions: [], anchors: [{ id: "ladder", boardId: ids.Pier, name: "Ladder", at: [8, 4], size: [1, 1] }, { id: "water", boardId: ids.Reef, name: "Water", at: [1, 1], size: [1, 1] }],
  links: [{ id: "dive", from: "ladder", to: "water", name, minutes: 5, party: "one" }, { id: "climb", from: "water", to: "ladder", name: "Climb", minutes: 5, party: "one" }], start: "ladder" });

test("the power goes at each write while a room is put in the game", { timeout: 600000 }, async t => {
  const k = await table(t), { f } = k; let n = 0, deaths = 0, stood = 0;
  const listed = async () => (await f.screen("dm", "Look")).hello.catalog.maps.filter(m => m.url.startsWith("/map-uploads/"));
  for (;;) {
    n++; await k.wall("Pier", n); const before = (await listed()).length, table = k.dm.hello.state.map, operationId = "put-" + n; assert.equal(before, n - 1);
    const died = await k.dies(n, () => k.put("Pier", operationId)), maps = await listed(); assert.equal(k.dm.hello.state.map, table);
    if (died) { deaths++; assert.ok([before, before + 1].includes(maps.length)); if (maps.length > before) stood++; }
    const told = await k.put("Pier", operationId); assert.equal(told.version, n); assert.equal((await listed()).length, n, "there once, however often it is asked for");
    // every room the game lists is whole: its picture, its walls and where it comes from
    for (const m of await listed()) {
      const got = await f.get(m.url, { "x-connection": k.dm.id }); assert.equal(got.status, 200); assert.ok(Buffer.from(await got.arrayBuffer()).equals(PICTURE));
      const c = await k.good("/api/map-configuration?map=" + encodeURIComponent(m.url)); assert.ok(c.configuration.vision.walls.length >= 1);
    }
    assert.equal((await k.draft("Pier")).published.version, n); if (!died) break; assert.ok(n < 60);
  }
  assert.ok(deaths >= 6, deaths + " places to die"); t.diagnostic(deaths + " places, " + stood + " of them with the room already there");
  assert.deepEqual(fs.readdirSync(path.join(f.data, "map-uploads")).filter(x => /tmp|part/.test(x)), []);
});

test("the power goes at each write while a hero travels: one place, one hero, one price", { timeout: 600000 }, async t => {
  const k = await table(t), { f } = k, urls = {}; for (const name of ["Pier", "Reef"]) urls[name] = (await k.put(name, "put-" + name)).url;
  await k.good(k.base + "/atlas", { operationId: "a", expectedRevision: 0, atlas: ATLAS(k.ids, "Dive") }); await k.good(k.base + "/atlas/publish", { operationId: "go", expectedRevision: 1 });
  let ada; const act = async a => { const r = await f.post("/api/action", { ...a, connection: ada.id }, { "x-connection": ada.id }); return { status: r.status, body: r.status === 204 ? {} : await r.json() }; };
  const join = async () => { ada = await f.screen("player", "Ada"); assert.ok((await act({ type: "playing", id: "hero-ada" })).status < 300); };
  ada = await f.screen("player", "Ada"); assert.ok((await act({ type: "sheet", sheet: { id: "hero-ada", name: "Ada the Brave", owner: "Ada", hp: 10, hpMax: 10 } })).status < 300); await act({ type: "playing", id: "hero-ada" });
  await f.action({ type: "map", url: urls.Pier }); const saved = () => fs.existsSync(f.stateFile) ? json(f.stateFile) : { tokens: [], chat: [] }, tokens = () => saved().tokens.filter(x => x.sheetId === "hero-ada");
  const token = await until("a token", () => tokens()[0]); await f.action({ type: "move", id: token.id, x: 0.85, y: 0.45 });
  const way = name => until("the way " + name, async () => { const m = (await act({ type: "playerDoorMarkers" })).body.playerExits; return m && m.exits.find(x => x.name === name && x.travel); });
  let n = 0, deaths = 0;
  for (;;) {
    n++; const here = n % 2 ? ["Dive", "Pier", "Reef"] : ["Climb", "Reef", "Pier"], w = await way(here[0]), requestId = "go-" + n, go = () => act({ type: "atlasTravel", heroId: "hero-ada", id: w.travel.id, requestId });
    await until("written", () => saved().atlas && saved().atlas.receipts.length === n - 1 || n === 1); await new Promise(r => setTimeout(r, 1300)); const time = JSON.stringify(saved().atlas && saved().atlas.minutes);
    const died = await k.dies(n, go); if (died) { deaths++; await join(); }
    const [one, ...more] = tokens(); assert.equal(more.length, 0, "one hero"); const went = one.map === urls[here[2]]; assert.ok(went || (died && one.map === urls[here[1]]), "in one of the two rooms");
    assert.equal((saved().atlas ? saved().atlas.receipts : []).filter(r => r.requestId === requestId || r.id === requestId || JSON.stringify(r).includes('"' + requestId + '"')).length, went ? 1 : 0); if (died && !went) assert.equal(JSON.stringify(saved().atlas && saved().atlas.minutes), time);
    const again = await (went ? go() : act({ type: "atlasTravel", heroId: "hero-ada", id: (await way(here[0])).travel.id, requestId })); assert.equal(again.status, 200, JSON.stringify(again.body)); assert.deepEqual([again.body.went, !!again.body.repeated], ["hero-ada", went]);
    assert.equal(tokens()[0].map, urls[here[2]]); assert.equal(saved().atlas.receipts.length, n); if (!died) break; assert.ok(n < 60);
  }
  assert.ok(deaths >= 2, deaths + " places to die"); t.diagnostic(deaths + " places");
});

test("the power goes at each write while a backup is made and put back", { timeout: 600000 }, async t => {
  const k = await table(t), { f } = k; for (const name of ["Pier", "Reef"]) await k.put(name, "put-" + name);
  const own = path.join(f.data, "map-atlas.json"), way = () => json(own).atlases[0].atlas.links[0].name, note = async word => { await f.action({ type: "chat", text: word }); }; let map = 0;
  const publish = async name => { await k.good(k.base + "/atlas", { operationId: "a" + ++map, expectedRevision: k.atlas || 0, atlas: ATLAS(k.ids, name) }); k.atlas = (await k.good(k.base + "/atlas")).revision; await k.good(k.base + "/atlas/publish", { operationId: "g" + map, expectedRevision: k.atlas }); };
  await publish("Old way"); k.ids.Cave = (await k.good(k.base + "/boards", { operationId: "Cave", name: "Cave", grid: { columns: 10, rows: 10, feetPerSquare: 5, pixelsPerSquare: 20 } })).id; k.revision.Cave = 0; await k.wall("Cave", 1); await note("old game"); let n = 0, deaths = 0;
  // made: a backup that is listed is a whole one
  for (;;) { n++; const had = (await k.good(B)).length, died = await k.dies(n, () => k.good(B, undefined, "POST")), now = await k.good(B); assert.ok([had, had + 1].includes(now.length)); if (now.length > had) { assert.deepEqual(now[0].parts, ["drawings", "region-maps"]); assert.ok(json(path.join(f.backups, now[0].id + ".json")).chat); } if (!died) break; deaths++; assert.ok(n < 60); }
  const kept = (await k.good(B))[0]; assert.equal(way(), "Old way"); t.diagnostic(deaths + " places while it is made");
  // put back: the game and its region map are of one time
  const says = () => { if (!fs.existsSync(f.stateFile)) return ""; const s = json(f.stateFile); return s.chat.some(c => c.text === "new game") ? "New way" : "Old way"; };
  for (n = 0, deaths = 0; ;) {
    n++; await note("new game"); await publish("New way"); k.revision.Cave = (await k.draft("Cave")).revision; await k.wall("Cave", 1 + n); await until("written", () => says() === "New way"); await new Promise(r => setTimeout(r, 150));
    const died = await k.dies(n, () => k.good(B + "/" + kept.id + "/restore?drawings=yes", undefined, "POST")); assert.equal(way(), says(), "the game and its region map belong together, death " + n);
    await k.draft("Cave"); if (!died) break; deaths++;
    await k.good(B + "/" + kept.id + "/restore?drawings=yes", undefined, "POST"); assert.deepEqual([way(), says()], ["Old way", "Old way"]); assert.deepEqual((await k.draft("Cave")).scene.entities.map(e => e.id), ["wall-1"]); k.atlas = (await k.good(k.base + "/atlas")).revision; assert.ok(n < 80);
  }
  t.diagnostic(deaths + " places while it is put back");
});
