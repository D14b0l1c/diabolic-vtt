// Run from repository root: node --test app/tests/map-publishing.test.js
// A drawn room put in the game (docs/map-publishing.md): the picture players get, the map it becomes, what a failure leaves, and
// what a player's screen is sent of it.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const Draw = require("../client/scene-draw.js");
const Geometry = require("../engine/scene-geometry.js");
const { apiFixture } = require("./api-test-kit.js");
const { until } = require("./darkness-kit.js");

const T = Geometry.TICKS, wall = (id, a, b) => ({ id, kind: "wall", layerId: "structure", a: a.map(n => n * T), b: b.map(n => n * T) }), add = entity => ({ type: "addEntity", entity });
const HARBOR = [wall("wall-mid", [5, 0], [5, 10]), { id: "door-hidden-vault", kind: "opening", layerId: "structure", parentId: "wall-mid", offsetTicks: 4 * T, widthTicks: T, type: "door", secret: true },
  { id: "lamp-east", kind: "light", layerId: "structure", at: [2.5 * T, 4.5 * T], brightFt: 20, dimFt: 40 }].map(add);
// a whole PNG of one colour
function png(width, height, shade = 90) {
  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const head = Buffer.alloc(4), end = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type), data]); head.writeUInt32BE(data.length); end.writeUInt32BE(crc(body)); return Buffer.concat([head, body, end]); };
  const size = Buffer.alloc(13); size.writeUInt32BE(width, 0); size.writeUInt32BE(height, 4); size[8] = 8;
  const row = Buffer.alloc(width + 1, shade); row[0] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", size), chunk("IDAT", zlib.deflateSync(Buffer.concat(Array(height).fill(row)))), chunk("IEND", Buffer.alloc(0))]);
}

test("the picture for players shows no secret door, light, area or grid, and no door as open or shut", () => {
  const drawn = (entities, options) => { // every call made on the canvas, in order
    const calls = [], ctx = new Proxy({}, { get: (_, k) => (...a) => { calls.push([k, ...a]); return { setTransform() {} }; }, set: (_, k, v) => { calls.push([k, typeof v === "string" || typeof v === "number" ? v : "art"]); return true; } });
    Draw.draw(ctx, { grid: { columns: 10, rows: 10, feetPerSquare: 5, pixelsPerSquare: 50 }, layers: [{ id: "structure", order: 0 }], entities }, { square: 50, ...options }); return JSON.stringify(calls);
  };
  const [plain, hidden, lamp] = HARBOR.map(c => c.entity), area = { id: "pit", kind: "terrain", layerId: "structure", points: [[0, 0], [T, 0], [T, T]], hazard: true };
  assert.equal(drawn([plain, hidden, lamp, area], { play: true }), drawn([plain], { play: true }));
  assert.notEqual(drawn([plain, hidden], { editing: true }), drawn([plain], { editing: true }), "the DM sees it while drawing");
  const door = more => drawn([plain, { ...hidden, secret: undefined, ...more }], { play: true }); assert.notEqual(door({}), drawn([plain], { play: true }));
  assert.equal(door({ initialState: "open" }), door({ locked: true }));
});

test("a picture is at most 4096 pixels long, and one of the DM's own keeps its size", () => {
  const g = { columns: 100, rows: 20, feetPerSquare: 5, pixelsPerSquare: 80 }; assert.equal(Geometry.playGrid(g).pixelsPerSquare, 40); assert.equal(Geometry.playGrid({ ...g, columns: 20 }).pixelsPerSquare, 80);
  const own = { widthPx: 9000, squareSizePx: 90.5 }; assert.equal(Geometry.playGrid(own), own);
});

test("a drawn room is put in the game: whole or not at all, beside the map that was there, and unknown to players until it is played", { timeout: 120000 }, async t => {
  const f = await apiFixture(t, { env: { MAP_BUILDER: "1" } }); let dm = await f.screen("dm", "Test DM"); const player = await f.screen("player", "Brin");
  const as = s => ({ "x-connection": s.id }), post = async (p, b, h = as(dm)) => { const r = await f.post("/api/map-projects" + p, b, h); return { status: r.status, body: await r.json() }; };
  const project = (await post("", { operationId: "p", name: "Harbor" })).body.id, board = (await post("/" + project + "/boards", { operationId: "b", name: "Smuggler vault", ambient: "dark", grid: { columns: 10, rows: 10, feetPerSquare: 5, pixelsPerSquare: 20 } })).body.id;
  assert.equal((await post("/" + project + "/commands", { operationId: "c1", expectedRevision: 0, boardId: board, commands: HARBOR })).status, 200);
  const publish = async (q, bytes = png(200, 200), h = as(dm)) => { const r = await fetch(f.base + "/api/map-projects/" + project + "/publish?" + new URLSearchParams({ boardId: board, ...q }), { method: "POST", body: bytes, headers: h }); return { status: r.status, body: await r.json() }; };
  const inGame = folder => path.join(f.data, folder), files = folder => fs.readdirSync(inGame(folder)).sort(), sent = s => JSON.stringify(s.messages); // the first game is kept in the data folder itself

  // looking from a square, by the lamp's light
  const look = (at, more = {}) => post("/" + project + "/preview", { boardId: board, at, ...more });
  const west = (await look([1, 4])).body.squares, east = (await look([8, 4])).body.squares;
  assert.equal(west[4], "bbbbb#####", "the secret door is shut"); assert.match(east[4], /^#+b#$/, "in the dark behind the wall"); assert.equal((await look([8, 4], { darkvisionFt: 60 })).body.squares[4], "#####dddbd");
  assert.equal((await look([10, 4])).status, 400); assert.equal((await post("/" + project + "/preview", { boardId: board, at: [1, 4] }, as(player))).status, 403);

  // refusals change nothing
  const before = [files("map-uploads"), files("map-configs")];
  for (const [q, bytes, status, code] of [[{ operationId: "x1", expectedRevision: 0 }, undefined, 409, "STALE_REVISION"], [{ operationId: "x2", expectedRevision: 1 }, png(200, 180), 422, "WRONG_PICTURE"], [{ operationId: "x3", expectedRevision: 1 }, "no picture", 400, "BAD_PICTURE"], [{ operationId: "x4", expectedRevision: 1, map: "/x.png" }, undefined, 400, "BAD_REQUEST"], [{ operationId: "x5" }, undefined, 400, "BAD_REQUEST"]]) {
    const r = await publish(q, bytes); assert.deepEqual([r.status, r.body.error && r.body.error.code], [status, code]);
  }
  assert.equal((await publish({ operationId: "x6", expectedRevision: 1 }, undefined, as(player))).status, 403);
  assert.deepEqual([files("map-uploads"), files("map-configs")], before);

  // the disk fails half way: a folder stands where the list of drawn rooms is written
  const table = dm.hello.state.map; fs.mkdirSync(path.join(f.data, "map-releases.json"));
  const failed = await publish({ operationId: "one", expectedRevision: 1 }); assert.deepEqual([failed.status, failed.body.error.code], [500, "SAVE_FAILED"]);
  assert.deepEqual([files("map-uploads"), files("map-configs")], before); fs.rmdirSync(path.join(f.data, "map-releases.json"));
  assert.equal((await (await f.get("/api/map-projects/" + project + "/boards/" + board + "/draft", as(dm))).json()).published, null); assert.equal((await f.screen("player", "Ada")).hello.state.map, table, "the map in play is the one it was");

  const one = await publish({ operationId: "one", expectedRevision: 1 }); assert.equal(one.status, 200, JSON.stringify(one.body));
  assert.match(one.body.releaseId, /^rel_[0-9a-f]{32}$/); assert.deepEqual([one.body.version, one.body.revision, one.body.name], [1, 1, "Smuggler vault"]);
  assert.deepEqual((await publish({ operationId: "one", expectedRevision: 1 })).body, { ...one.body, repeated: true }); assert.equal((await publish({ operationId: "one", expectedRevision: 1 }, png(200, 200, 7))).body.error.code, "OPERATION_REUSED");
  assert.equal(files("map-uploads").length, 1);
  const secret = /Smuggler|vault|rel_|door-hidden|lamp-east|wall-mid|secret/i, key = one.body.releaseId.slice(4, 28);
  await f.action({ type: "chat", text: "still here" }); await until("the player is up to date", () => player.messages.some(m => JSON.stringify(m).includes("still here")));
  assert.ok(!sent(player).includes(key) && !secret.test(sent(player)), "nothing of it before it is played");

  // played: the player's screen gets the map, and still nothing of the secret door
  await f.action({ type: "map", url: one.body.url }); await until("the room is on the player's screen", () => sent(player).includes(key));
  const text = sent(player); assert.ok(!/door-hidden|lamp-east|wall-mid|"secret"/.test(text), "no secret of the drawing in what was sent");
  const picture = await fetch(f.base + one.body.url); assert.deepEqual(Buffer.from(await picture.arrayBuffer()), png(200, 200));

  // drawn on and put in again: a second map, the one in play untouched
  const config = () => crypto.createHash("sha256").update(fs.readFileSync(path.join(inGame("map-configs"), crypto.createHash("sha256").update(one.body.url).digest("hex") + ".json"))).digest("hex"), was = config();
  assert.equal((await post("/" + project + "/commands", { operationId: "c2", expectedRevision: 1, boardId: board, commands: [add(wall("wall-new", [0, 7], [5, 7]))] })).status, 200);
  const two = await publish({ operationId: "two", expectedRevision: 2 }); assert.deepEqual([two.body.version, two.body.name], [2, "Smuggler vault v2"]); assert.notEqual(two.body.url, one.body.url);
  assert.equal(config(), was); assert.equal(files("map-uploads").length, 2);
  const draft = await (await f.get("/api/map-projects/" + project + "/boards/" + board + "/draft", as(dm))).json(); assert.equal(draft.published.releaseId, two.body.releaseId);
  const listed = await (await f.get("/api/map-projects", as(dm))).json(); assert.equal(listed.projects.find(p => p.id === project).boards.find(b => b.id === board).map, draft.published.url, "the list says which map of the game a room is");

  // a restart keeps it all
  await f.s.stop(); await f.s.start(); dm = await f.screen("dm", "Test DM"); const again = await f.screen("player", "Brin");
  assert.equal(dm.hello.state.map, one.body.url); assert.ok(!sent(again).includes(two.body.releaseId.slice(4, 28)), "the second one is still the DM's alone");
  assert.deepEqual((await publish({ operationId: "two", expectedRevision: 2 })).body, { ...two.body, repeated: true });
});
