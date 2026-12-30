// Run from repository root: node --test app/tests/homebrew-rooms.test.js
// Rooms somebody sent in a ZIP (engine/homebrew-rooms.js, docs/workshop.md): drawn ones, and finished ones with their pictures. What is
// wrong is said before anything is added; what is added is exactly what was chosen, once, and unknown to players until it is played.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const Rooms = require("../engine/homebrew-rooms.js");
const Atlas = require("../engine/map-atlas-pack.js");
const Drafts = require("../engine/map-drafts.js");
const DraftFiles = require("../engine/map-draft-files.js");
const Package = require("../engine/campaign-package.js");
const Setups = require("../engine/map-setup-bundle.js");
const UI = require("../client/workshop.js");
const { folder } = require("./storage/storage-kit.js");
const { apiFixture, until } = require("./api-test-kit.js");

function png(width, height, shade = 90) {
  const chunk = (type, data) => { const head = Buffer.alloc(4), end = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type), data]); head.writeUInt32BE(data.length); end.writeUInt32BE(Package.crc32(body)); return Buffer.concat([head, body, end]); };
  const size = Buffer.alloc(13); size.writeUInt32BE(width, 0); size.writeUInt32BE(height, 4); size[8] = 8;
  const row = Buffer.alloc(width + 1, shade); row[0] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", size), chunk("IDAT", zlib.deflateSync(Buffer.concat(Array(height).fill(row)))), chunk("IEND", Buffer.alloc(0))]);
}
// a ZIP of the files of `put(dir)`, in one folder or at the top
function zip(t, put) {
  const dir = folder(t), out = path.join(folder(t), "a.zip"); put(dir); Package.exportZip(dir, out, { top: "sent" }); return fs.readFileSync(out);
}
const write = (dir, files) => { for (const [n, d] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, n)), { recursive: true }); fs.writeFileSync(path.join(dir, n), d); } };
const line = (ax, ay, bx, by, more = {}) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by }, ...more });
const setup = (map, { grid = true, doors = 1 } = {}) => ({ map, configuration: { version: 1, map, vision: { ambient: "dark", walls: [line(0.5, 0, 0.5, 0.4), line(0.5, 0.6, 0.5, 1)], doors: doors ? [line(0.5, 0.4, 0.5, 0.6, { state: "closed" })] : [], windows: [], lights: [{ position: { x: 0.2, y: 0.5 }, brightFeet: 20, dimFeet: 40 }] },
  doorIds: doors ? ["door-1"] : [], lightIds: ["light-1"], ...(grid ? { grid: { squareSizePx: 10, offsetXPx: 0, offsetYPx: 0 } } : {}) } });
const setups = (...entries) => JSON.stringify({ format: Setups.FORMAT, version: 1, entries });
const MILL = "/map-uploads/0a1b2c3d4e-Old%20mill.png", CAVE = "/content/Lairs/images/02%20Sea%20cave%20map.png";
const finished = t => zip(t, dir => write(dir, { "map-setups.json": setups(setup(MILL), setup(CAVE, { doors: 0 }), setup("/map-uploads/Lost%20room.png")), "pictures/Old mill.png": png(200, 100), "pictures/02 Sea cave map.png": png(200, 100, 40), "pictures/extra.png": png(10, 10) }));
// a project with one board and a wall, as a campaign carries it
function drawn(t, { name = "Harbor", campaign = false, picture = false } = {}) {
  const drafts = Drafts.create({ kits: [], store: DraftFiles.create({ root: folder(t) }) }), who = { holder: "c", name: "DM" };
  const p = drafts.createProject("g", { operationId: "p", name }), b = drafts.createBoard("g", p.id, { operationId: "b", name: "Vault", ambient: "dark", grid: { columns: 10, rows: 10, feetPerSquare: 5, pixelsPerSquare: 20 } });
  drafts.run("g", p.id, who, { operationId: "c", expectedRevision: 0, boardId: b.id || b.boards[0].id, commands: [{ type: "addEntity", entity: { id: "wall-1", kind: "wall", layerId: "structure", a: [0, 0], b: [600, 0] } }] });
  if (picture) drafts.addAsset("g", p.id, { bytes: png(20, 20), mime: "image/png", width: 20, height: 20 }, { name: "chart" });
  return zip(t, dir => { Atlas.write(dir, drafts.pack("g", () => null)); if (campaign) write(dir, { "campaign.json": "{}" }); });
}
const codes = r => r.findings.map(f => f.code);

test("finished rooms: each setup finds its picture, says what it holds, and one without its picture does not stop the others", t => {
  const file = finished(t), r = Rooms.look(file);
  assert.deepEqual(r.preview.entries.map(e => [e.name, e.status, e.about]), [["Old mill", "new", "2 walls, 1 door, 1 light"], ["02 Sea cave", "new", "2 walls, 1 light"], ["Lost room", "blocked", "2 walls, 1 door, 1 light"]]);
  assert.deepEqual(codes(r).sort(), ["PICTURE_MISSING", "PICTURE_UNUSED"]); assert.equal(r.preview.usable, false); assert.equal(r.preview.digest, undefined);
  const good = Rooms.look(file, "valid"); assert.equal(good.preview.usable, true); assert.equal(good.preview.summary.notChosen, 1);
  const one = Rooms.look(file, ["map:" + r.preview.entries[0].id]); assert.notEqual(one.preview.digest, good.preview.digest); assert.equal(Rooms.look(file, ["map:x"]).preview.usable, false);
  const room = Rooms.open(file).items[0].room; assert.equal(room.configurationFor("/map-uploads/new.png").map, "/map-uploads/new.png"); assert.throws(() => room.configurationFor("/etc/passwd"));
  const single = Rooms.look(zip(t, dir => write(dir, { "a.json": setups(setup(MILL, { grid: false })), "whatever.png": png(200, 100) }))); assert.deepEqual(codes(single), ["NO_SCALE"]); assert.equal(single.preview.usable, true, "one setup and one picture belong together");
});

test("drawn rooms: known again by what is in them, taken from a whole campaign too, and never as already in a game", t => {
  const file = drawn(t), [a] = Rooms.open(file).items; assert.match(a.id, /^hb-[0-9a-f]{32}$/); assert.equal(a.name, "Harbor"); assert.ok(a.drawing.boards.every(b => !("published" in b)));
  assert.equal(Rooms.open(file).items[0].id, a.id); assert.notEqual(Rooms.open(drawn(t, { name: "Harbor 2" })).items[0].id, a.id);
  const whole = Rooms.look(drawn(t, { campaign: true })); assert.deepEqual([codes(whole), whole.preview.usable], [["ONLY_ROOMS"], true]);
});

test("what is no ZIP of rooms says so, and nothing in one can stop the check", t => {
  const says = put => { const r = Rooms.look(zip(t, put)); assert.equal(r.preview, undefined); return codes(r)[0]; };
  assert.equal(says(d => write(d, { "campaign.json": "{}" })), "WRONG_IMPORT");
  assert.equal(says(d => write(d, { "readme.md": "x" })), "FORMAT_UNSUPPORTED");
  assert.equal(says(d => write(d, { "a.json": setups(), "b.png": png(2, 2) })), "NO_ROOMS");
  assert.equal(says(d => write(d, { "a.json": setups(setup(MILL)), "b.json": setups(setup(MILL)) })), "BAD_ZIP");
  assert.equal(says(d => write(d, { "a.json": JSON.stringify({ format: Setups.FORMAT, version: 2, entries: [] }) })), "SCHEMA_TOO_NEW");
  assert.equal(says(d => write(d, { "content/atlas/atlas.json": "{" })), "BAD_DRAWINGS");
  assert.deepEqual(codes(Rooms.look(Buffer.from("PK\u0003\u0004 and no more, but long enough to look at"))), ["BAD_ZIP"]);
  const odd = Rooms.look(zip(t, d => write(d, { "a.json": setups(null, 5, { map: 7 }, { map: MILL, configuration: {} }, setup(MILL), setup(MILL)), "Old mill.png": png(200, 100) })));
  assert.deepEqual(odd.preview.entries.map(e => e.status), ["blocked", "blocked", "blocked", "blocked", "new", "blocked"]); assert.ok(codes(odd).includes("ROOM_TWICE"));
});

async function table(t, env = {}) {
  const f = await apiFixture(t, { env: { WORKSHOP: "1", ...env } }), dm = await f.screen("dm", "Test DM"), player = await f.screen("player", "Brin"), as = { "x-connection": dm.id };
  const c = UI.controller({ fetch: (u, o) => fetch(f.base + u, o), headers: () => as, confirm: () => true, wait: ms => new Promise(r => setTimeout(r, ms)), newKey: () => crypto.randomUUID(), render() {} });
  await c.look(); const send = (bytes, name = "rooms.zip") => c.send(Object.assign(new Blob([bytes]), { name }));
  const uploads = () => fs.readdirSync(path.join(f.data, "map-uploads")).filter(n => /\.png$/.test(n)).sort();
  return { f, dm, player, as, c, send, uploads };
}

test("finished rooms become maps of the game: the chosen ones, once, with walls and scale, and no player hears of them", { timeout: 120000 }, async t => {
  const { f, dm, player, as, c, send, uploads } = await table(t);
  await send(finished(t)); assert.equal(c.file.family, "rooms-zip", c.message); assert.equal(c.file.preview.usable, false); assert.deepEqual(uploads(), []);
  assert.match(UI.HTML(c), /Lost room/); assert.equal(c.entries[0].about, "20 x 10 squares, 2 walls, 1 door, 1 light"); await c.choose("valid"); assert.match(UI.HTML(c), /Add 2 rooms to this game/);
  const id = c.file.id, digest = c.file.preview.digest, tag = c.tag, ask = (body, more = {}) => f.post("/api/v1/workshop/imports/" + id + "/install", body, { ...as, "if-match": tag, "idempotency-key": "k-12345678", ...more });
  assert.equal((await ask({ digest: "sha256:0" })).status, 409); assert.equal((await ask({ digest }, { "x-connection": player.id })).status, 403); assert.equal((await ask({ digest }, { "if-match": '"x"' })).status, 412); assert.deepEqual(uploads(), []);
  const first = await ask({ digest }), said = await first.json(); assert.equal(first.status, 201); assert.deepEqual(said.rooms.map(r => [r.name, r.as, r.added]), [["Old mill", "map", true], ["02 Sea cave", "map", true]]);
  const again = await ask({ digest }); assert.equal(again.status, 200); assert.equal((await again.json()).status, "unchanged"); assert.equal(uploads().length, 2);
  const url = "/map-uploads/" + encodeURIComponent(uploads().find(n => n.includes("Old mill"))), config = await (await fetch(f.base + "/api/map-configuration?map=" + encodeURIComponent(url), { headers: as })).json();
  assert.equal((config.configuration || config).vision.doors.length, 1); assert.equal((config.configuration || config).map, url);
  await until("the DM's status line knows that vision is on there", () => (dm.last("state")?.state.visionOn || {})[url] === "on");
  assert.doesNotMatch(JSON.stringify(player.messages), /Old mill|Sea cave/);
  await send(finished(t)); assert.deepEqual(c.entries.map(e => e.status), ["unchanged", "unchanged", "blocked"]);
  await send(zip(t, d => write(d, { "a.json": setups(setup(MILL)), "Old mill.png": png(9, 100) }))); assert.deepEqual([c.entries[0].status, c.file.findings[0].code, c.file.preview.usable], ["blocked", "WRONG_PICTURE", false]);
  await send(zip(t, d => write(d, { "a.json": setups(setup(MILL)), "Old mill.png": "not a picture" }))); assert.equal(c.file.findings[0].code, "BAD_PICTURE"); await c.choose("valid"); assert.equal(c.file.preview.usable, false); assert.equal(uploads().length, 2);
});

test("drawn rooms become drawings of the game, not maps; without the map builder they are refused with the reason", { timeout: 120000 }, async t => {
  const file = drawn(t), off = await table(t); await off.send(file); assert.deepEqual([off.c.file.findings[0].code, off.c.file.preview.usable], ["MAP_BUILDER_OFF", false]);
  const { f, as, c, send, uploads } = await table(t, { MAP_BUILDER: "1" }), projects = async () => (await (await fetch(f.base + "/api/map-projects", { headers: as })).json()).projects;
  await send(file); assert.equal(await c.install(), true, c.message); assert.match(c.message, /drawing page.*Harbor/);
  assert.deepEqual((await projects()).map(p => p.name), ["Harbor"]); assert.deepEqual(uploads(), []);
  await send(file); assert.equal(c.entries[0].status, "unchanged"); await c.install(); assert.match(c.message, /already/); assert.equal((await projects()).length, 1);
});

test("a game with no room for all of them gets none, and a ZIP may be larger than a file of entries", { timeout: 120000 }, async t => {
  const { f, as, c, send, uploads } = await table(t, { MAP_COUNT_LIMIT: "1" }); await send(finished(t)); await c.choose("valid");
  assert.equal(await c.install(), false); assert.match(c.message, /at most 1 maps/); assert.deepEqual(uploads(), []);
  const start = (purpose, declaredBytes) => f.post("/api/v1/workshop/imports", { purpose, fileName: "a.zip", declaredBytes }, { ...as, "idempotency-key": crypto.randomUUID() }).then(r => r.status);
  assert.deepEqual([await start("content", 20e6), await start("rooms", 20e6), await start("rooms", 70e6), await start("map", 5)], [413, 201, 413, 400]);
  assert.deepEqual([await start("rooms", 9), await start("rooms", 9), await start("content", 9)], [201, 507, 201]);
});

test("a ZIP made here is read again: two rooms of one name stay two, and one that was never set up is a bright, empty room", () => {
  const { map, ...configuration } = setup(MILL).configuration, rooms = [{ name: "Old mill", ext: "png", picture: png(200, 100), configuration: { ...configuration, map } }, { name: "Old mill", ext: "png", picture: png(200, 100, 7), configuration: null }];
  const file = Rooms.packMaps(rooms), read = Rooms.open(file); assert.deepEqual(file, Rooms.packMaps(rooms), "the same rooms give the same file");
  assert.deepEqual(read.items.map(r => [r.name, r.findings.map(f => f.code)]), [["Old mill", []], ["Old mill", ["NO_SCALE"]]]); assert.deepEqual(read.findings, []);
  assert.deepEqual(read.items.map(r => r.room.picture), rooms.map(r => r.picture)); assert.deepEqual(read.items[0].room.configurationFor(MILL), setup(MILL).configuration);
  assert.match(Package.readZip(file).find(f => /rooms\.txt$/.test(f.name)).data.toString(), /Exits to other rooms.*stay in the game/);
  assert.throws(() => Package.zip([{ name: "a.txt", data: Buffer.from("") }, { name: "a.txt", data: Buffer.from("") }], { top: "x" }), /same name/); assert.throws(() => Package.zip([{ name: "../a.txt", data: Buffer.from("") }], { top: "x" }), /unsafe/);
});

test("rooms of one game are saved as a ZIP and taken by another: finished ones and drawings, with what stays behind told, and by the DM alone", { timeout: 180000 }, async t => {
  const a = await table(t, { MAP_BUILDER: "1" }), saved = []; a.c.able && await a.send(finished(t)); await a.c.choose("valid"); assert.equal(await a.c.install(), true, a.c.message); await a.send(drawn(t)); assert.equal(await a.c.install(), true, a.c.message);
  const c = UI.controller({ fetch: (u, o) => fetch(a.f.base + u, o), headers: () => a.as, save: (blob, name) => saved.push([blob, name]), render() {} }); await c.look();
  const mill = "/map-uploads/" + encodeURIComponent(a.uploads().find(n => n.includes("Old mill"))); assert.ok((await a.f.post("/api/action", { type: "add", name: "Ghoul", kind: "monster", map: mill, x: 0.5, y: 0.5, hpMax: 5, url: "" }, a.as)).status < 300);
  assert.equal(await c.readOwn(), true, c.message); assert.deepEqual(c.rooms.map(r => [r.as, r.name, r.stays, r.held]), [["map", "02 Sea cave", [], null], ["map", "Old mill", ["1 token"], null], ["drawing", "Harbor", [], null]].sort((x, y) => c.rooms.findIndex(r => r.name === x[1]) - c.rooms.findIndex(r => r.name === y[1])));
  assert.match(UI.HTML(c), /Old mill<\/b><\/label> <small>stays here: 1 token/);
  const before = a.uploads(); assert.equal(await c.save({}), false); for (const as of ["map", "drawing"]) assert.equal(await c.save({ [as + "s"]: c.rooms.filter(r => r.as === as).map(r => r.id) }), true, c.message);
  assert.match(c.message, /1 room saved as rooms\.zip\. Exits/); assert.deepEqual(a.uploads(), before);
  const b = await table(t, { MAP_BUILDER: "1" }), [maps, drawings] = saved.map(([blob]) => blob);
  await b.send(maps); assert.deepEqual(b.c.entries.map(e => [e.name, e.status]).sort(), [["02 Sea cave", "new"], ["Old mill", "new"]]); assert.equal(await b.c.install(), true, b.c.message); assert.equal(b.uploads().length, 2);
  const of = async (x, url) => { const r = await (await fetch(x.f.base + "/api/map-configuration?map=" + encodeURIComponent(url), { headers: x.as })).json(), { map, ...rest } = r.configuration || r; return rest; };
  const there = "/map-uploads/" + encodeURIComponent(b.uploads().find(n => n.includes("Old mill"))); assert.deepEqual((await of(b, there)).vision, (await of(a, mill)).vision);
  assert.deepEqual(fs.readFileSync(path.join(b.f.data, "map-uploads", decodeURIComponent(there.slice(13)))), fs.readFileSync(path.join(a.f.data, "map-uploads", decodeURIComponent(mill.slice(13)))));
  await b.send(drawings); assert.equal(await b.c.install(), true, b.c.message); assert.match(b.c.message, /drawing page.*Harbor/);
  const ask = (body, as = a.as) => a.f.post("/api/v1/workshop/rooms/export", body, as).then(r => r.status);
  assert.deepEqual([await ask({ as: "map", rooms: [mill] }, { "x-connection": a.player.id }), await ask({ as: "map", rooms: ["/content/x.png"] }), await ask({ as: "map", rooms: ["/map-uploads/../state.json"] }), await ask({ as: "x", rooms: [mill] }), await ask({ as: "map", rooms: [mill, mill] })], [403, 404, 404, 400, 400]);
});

test("a room drawn with a picture nobody has cleared is not passed on, as a drawing or as a map", { timeout: 120000 }, async t => {
  const { f, as } = await table(t, { MAP_BUILDER: "1" }), post = async (p, b, h = {}) => { const r = await f.post(p, b, { ...as, ...h }), j = await r.json().catch(() => ({})); assert.ok(r.status < 300, p + " " + JSON.stringify(j)); return j; };
  const file = drawn(t, { picture: true }); const up = await post("/api/v1/workshop/imports", { purpose: "rooms", fileName: "a.zip", declaredBytes: file.length }, { "idempotency-key": "k-picture-1" });
  await fetch(f.base + "/api/v1/workshop/imports/" + up.id + "/file", { method: "PUT", body: file, headers: as }); let tag; const job = await until("checked", async () => { const r = await fetch(f.base + "/api/v1/workshop/imports/" + up.id, { headers: as }), j = await r.json(); tag = r.headers.get("etag"); return j.state === "ready" && j; });
  await post("/api/v1/workshop/imports/" + up.id + "/install", { digest: job.preview.digest }, { "if-match": tag, "idempotency-key": "k-picture-2" });
  // the drawing goes in the game as a map: that one is not passed on either
  const [project] = (await (await fetch(f.base + "/api/map-projects", { headers: as })).json()).projects, [board] = project.boards, draft = await (await fetch(f.base + "/api/map-projects/" + project.id + "/boards/" + board.id + "/draft", { headers: as })).json(), side = 10 * 20;
  const put = await fetch(f.base + "/api/map-projects/" + project.id + "/publish?" + new URLSearchParams({ operationId: "put", boardId: board.id, expectedRevision: draft.revision }), { method: "POST", body: png(side, side), headers: as }), said = await put.json(); assert.equal(put.status, 200, JSON.stringify(said));
  const { rooms } = await (await fetch(f.base + "/api/v1/workshop/rooms", { headers: as })).json(); assert.deepEqual(rooms.map(r => r.as), ["map", "drawing"]); for (const r of rooms) assert.match(r.held, /may be passed on: chart/);
  assert.equal((await f.post("/api/v1/workshop/rooms/export", { as: "map", rooms: [rooms[0].id] }, as)).status, 409); rooms.shift();
  const r = await f.post("/api/v1/workshop/rooms/export", { as: "drawing", rooms: [rooms[0].id] }, as); assert.deepEqual([r.status, (await r.json()).error.code], [409, "PICTURE_NOT_CLEARED"]);
  assert.match(UI.HTML({ rooms, able: { operations: [] } }), /disabled> <b>Harbor/);
});
