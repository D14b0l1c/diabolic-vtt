// Run from repository root: node --test app/tests/map-legacy-rooms.test.js
// Two rooms as they are set up today (fixtures/maps/): a campaign room with a closed door, a secret door, a hung lamp and
// ground at several heights, and a room on an uploaded picture with a grid that does not start at the picture's corner. What
// they are in play, what a restart keeps and what players are sent is recorded here, so that a new way of drawing maps can be
// checked against it (docs/map-builder-baseline.md). A test named "today:" records a limit of today's rooms, not a wish.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const zlib = require("node:zlib");
const MapConfiguration = require("../engine/map-configuration.js");
const Vision = require("../engine/vision.js");
const Terrain = require("../engine/terrain.js");
const MapRegions = require("../engine/map-regions.js");
const Exploration = require("../engine/exploration.js");
const { HALL, serve, sheet, until } = require("./darkness-kit.js");
const { fetchTimed: fetch, dmConnection } = require("./server-test-kit.js");

const fixture = name => fs.readFileSync(path.join(__dirname, "fixtures", "maps", name + ".json"), "utf8");
const CAMPAIGN = JSON.parse(fixture("campaign-room")), UPLOADED = JSON.parse(fixture("uploaded-room"));

// a whole PNG of one grey, width x height
function png(width, height) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(zlib.crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(Buffer.alloc((width + 1) * height, 128))), chunk("IEND", Buffer.alloc(0))]);
}

// The campaign ships the first room's setup; the second is uploaded and set up by the DM. Hero A and Hero B stand on the two
// sides of the campaign room's door, Hero C in the uploaded room. Vision is on in both rooms.
async function table(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-maps-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data);
  fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  fs.mkdirSync(path.join(content, "content", "map-configs"), { recursive: true });
  fs.writeFileSync(path.join(content, "Lairs", "images", "00 Start map.png"), png(1000, 1000));
  const shipped = path.join(content, "content", "map-configs", "00-start.json");
  fs.writeFileSync(shipped, fixture("campaign-room"));
  const s = await serve(t, { root, data, content });
  Object.assign(s, { shipped, file: path.join(data, "state.json"), overrideFile: url => path.join(data, "map-configs", crypto.createHash("sha256").update(url).digest("hex") + ".json") });
  s.asDM = async (address, options = {}) => fetch(s.base + address, { ...options, headers: { ...options.headers, "x-connection": await dmConnection(s.base) } });
  s.setup = async url => { const r = await s.asDM("/api/map-configuration?map=" + encodeURIComponent(url)); assert.equal(r.status, 200); return r.json(); };
  s.configure = async body => { const r = await s.asDM("/api/map-configuration", { method: "POST", body: JSON.stringify(body) }); assert.equal(r.status, 200, await r.clone().text()); return r.json(); };
  s.open = async () => { s.watcher = await s.screen("dm", "Test DM"); };
  s.token = name => s.watcher.state().tokens.find(k => k.name === name);
  await s.open();
  const up = await s.asDM("/api/map-upload", { method: "POST", headers: { "x-map-name": "Cellar" }, body: png(800, 800) });
  assert.equal(up.status, 200, await up.clone().text());
  s.cellar = (await up.json()).url;
  await s.dm({ type: "grid", url: HALL, cols: 20 });
  await s.configure({ type: "save", url: s.cellar, configuration: { ...UPLOADED, map: s.cellar } });
  for (const url of [HALL, s.cellar]) await s.configure({ type: "toggle", url, enabled: true });
  for (const [id, name, owner] of [["hero-00a", "Hero A", "Player One"], ["hero-00b", "Hero B", "Player Two"], ["hero-00c", "Hero C", "Player Three"]]) await s.dm({ type: "sheet", owner, sheet: sheet(id, name) });
  await s.dm({ type: "room", id: "hero-00c", url: s.cellar });
  await s.sync(s.watcher);
  await s.dm({ type: "move", id: s.token("Hero A").id, x: 0.475, y: 0.525 });
  await s.dm({ type: "move", id: s.token("Hero B").id, x: 0.675, y: 0.525 }); // on the 10 ft ledge
  await s.dm({ type: "move", id: s.token("Hero C").id, x: 0.2875, y: 0.6063 });
  await s.sync(s.watcher);
  s.players = async () => {
    const list = [];
    for (const [name, hero] of [["Player One", "hero-00a"], ["Player Two", "hero-00b"], ["Player Three", "hero-00c"]]) list.push(await s.screen("player", name, hero));
    await s.sync(...list, s.watcher);
    return list;
  };
  // what this game holds of the two rooms
  s.kept = async () => {
    await s.sync(s.watcher);
    const out = { tokens: s.watcher.state().tokens.map(({ id, name, map, x, y }) => ({ id, name, map, x, y })) };
    for (const [key, url] of [["hall", HALL], ["cellar", s.cellar]]) {
      const { configuration, source, warnings, revision, enabled, runtimeActive } = await s.setup(url);
      out[key] = { configuration, source, warnings, revision, enabled, runtimeActive };
    }
    return out;
  };
  // What the saved game holds of it. The server saves a moment after a change, so the file can still be the one from before: `since` is
  // what was read then, and the answer is the save in which Hero A and Hero B, who see through the door, have both moved on from it.
  s.saved = () => { try { return JSON.parse(fs.readFileSync(s.file, "utf8")).exploration?.maps; } catch { return undefined; } };
  s.explored = since => until("the exploration is saved", () => {
    const maps = s.saved(), moved = id => !since || JSON.stringify(maps[HALL][id]) !== JSON.stringify(since[HALL]?.[id]);
    return maps && maps[HALL]?.["hero-00a"] && maps[HALL]?.["hero-00b"] && maps[s.cellar]?.["hero-00c"] && moved("hero-00a") && moved("hero-00b") && maps;
  });
  return s;
}
// Player One's hero works the one door it can see
async function workDoor(s, one, state) {
  const marker = one.messages.filter(m => m.playerDoors || m.state?.playerDoors).map(m => m.playerDoors || m.state.playerDoors).at(-1)?.markers.find(m => m.tokenId);
  assert.ok(marker, "the door beside the hero is shown to its player");
  const answer = await s.action({ type: "playerDoor", connection: one.id, map: HALL, handle: marker.handle, tokenId: marker.tokenId, state }, "Player One", "player");
  assert.deepEqual(answer, [204, ""]);
}

test("both rooms are read and written back without a change", () => {
  for (const [name, room] of [["campaign-room", CAMPAIGN], ["uploaded-room", UPLOADED]]) {
    const read = MapConfiguration.validateEnvelope(JSON.parse(fixture(name)), room.map);
    assert.deepEqual(read, room, name);
    assert.deepEqual(MapConfiguration.validateEnvelope(JSON.parse(JSON.stringify(read)), room.map), read, name + ": again");
    MapConfiguration.validatePlay(read);
  }
});

test("the limits a drawn room has to fit in", () => {
  assert.equal(MapConfiguration.MAX_BYTES, 128 * 1024);
  const { segments, lights, crossings, rayTests } = Vision.LIMITS;
  assert.deepEqual({ segments, lights, crossings, rayTests }, { segments: 500, lights: 64, crossings: 128, rayTests: 4500000 });
  assert.deepEqual([Terrain.MAX_AREAS, Terrain.MAX_POINTS, Terrain.MIN_FEET, Terrain.MAX_FEET, MapRegions.MAX_REGIONS], [64, 32, -500, 500, 64]);
  // the counts are not reached together: with parallel walls that never cross, sight allows this many lights
  const walls = n => Array.from({ length: n }, (_, i) => ({ a: { x: (i + 1) / (n + 2), y: 0.2 }, b: { x: (i + 1) / (n + 2), y: 0.8 } }));
  const lightsFor = n => Vision.complexity({ ambient: "dark", walls: walls(n), doors: [], windows: [], lights: [] }).maxLights;
  assert.deepEqual([50, 100, 200, 300, 400, 500].map(lightsFor), [64, 45, 10, 3, 1, 0]);
  assert.throws(() => Vision.complexity({ ambient: "dark", walls: walls(501), doors: [], windows: [], lights: [] }), /at most 500/);
});

test("a door opened in play, the heights, the grid, the heroes and what they explored come back after a restart", { timeout: 120000 }, async t => {
  const s = await table(t), shipped = fs.readFileSync(s.shipped, "utf8");
  const [one, two, three] = await s.players();
  const before = await s.kept();
  assert.deepEqual([before.hall.source, before.cellar.source], ["campaign", "override"]);
  assert.deepEqual(before.hall.configuration, CAMPAIGN);
  assert.deepEqual(before.cellar.configuration, { ...UPLOADED, map: s.cellar });
  assert.ok(before.hall.runtimeActive && before.cellar.runtimeActive, "players are sent what their heroes see");
  assert.equal(one.state().tokens.some(k => k.name === "Hero B"), false, "the closed door hides Hero B");

  const squares = screen => Exploration.count(Exploration.decode(screen.state().explored, { squaresAcross: 20, width: 1000, height: 1000 }));
  const closed = squares(one), behindTheDoor = await s.explored();
  await workDoor(s, one, "open");
  await until("Hero B is seen through the door", () => one.state().tokens.some(k => k.name === "Hero B"));
  assert.ok(squares(one) > closed, "and more of the room is explored");
  await s.sync(one, two, three, s.watcher);
  const after = await s.kept(), explored = await s.explored(behindTheDoor);
  assert.deepEqual(after.hall.configuration.doorIds, CAMPAIGN.doorIds);
  assert.deepEqual(after.hall.configuration.lightIds, CAMPAIGN.lightIds);
  assert.deepEqual(after.hall.configuration.vision.doors.map(d => [d.state, d.secret === true]), [["open", false], ["closed", true]]);
  assert.deepEqual(after.hall.configuration.terrain, CAMPAIGN.terrain);
  assert.deepEqual(after.cellar, before.cellar, "the other room is as it was");

  const ground = async () => { const r = await s.asDM("/api/elevation-ground?map=" + encodeURIComponent(HALL) + "&points=" + encodeURIComponent("0.675,0.525;0.225,0.525")); return [r.status, await r.text()]; };
  const heights = await ground();
  assert.equal(heights[0], 200, heights[1]);
  await s.stop(); await s.start(); await s.open();
  assert.deepEqual(await s.kept(), after);
  assert.deepEqual(await ground(), heights);
  await s.players();
  assert.deepEqual(await s.explored(), explored);
  assert.equal(fs.readFileSync(s.shipped, "utf8"), shipped, "the campaign's own file is never written");
});

test("players are sent nothing of the setup, of the secret door or of the other room", { timeout: 120000 }, async t => {
  const s = await table(t), players = await s.players(), [one, , three] = players;
  await workDoor(s, one, "open");
  await s.sync(...players, s.watcher);
  for (const c of players) {
    for (const word of ["hall-gate", "hidden-panel", "hall-lamp", "cellar-door", "Stone ledge", "Loading platform", "Quiet corner", "doorIds", "lightIds", "blocksSight", "\"secret\"", "\"elevation\"", "\"slope\""])
      assert.equal(c.raw.includes(word), false, c.name + " was sent " + word);
    const doors = c.messages.map(m => m.playerDoors || m.state?.playerDoors).filter(Boolean).flatMap(d => d.markers);
    assert.equal(doors.some(d => Math.abs(d.x - 0.5) < 1e-6 && Math.abs(d.y - 0.825) < 1e-6), false, c.name + " was sent the secret door");
  }
  // the split party: tokens only of the room the player's own hero is in
  assert.deepEqual([...new Set(one.state().tokens.map(k => k.map))], [HALL]);
  assert.deepEqual([...new Set(three.state().tokens.map(k => k.map))], [s.cellar]);
  // the setup routes answer the DM's screen only, whoever asks
  const address = "/api/map-configuration?map=" + encodeURIComponent(HALL);
  for (const headers of [{}, { "x-connection": one.id }, { "x-connection": "no-such-screen" }])
    for (const [where, options] of [[address, {}], ["/api/map-setups/export", {}], ["/api/map-setups/status", {}], ["/api/hero-preview?map=" + encodeURIComponent(HALL), {}],
      ["/api/map-configuration", { method: "POST", body: JSON.stringify({ type: "clear", url: HALL }) }], ["/api/map-setups/import?step=apply", { method: "POST", body: "{}" }],
      ["/api/map-upload", { method: "POST", body: png(8, 8) }], ["/api/map-manage", { method: "POST", body: JSON.stringify({ type: "delete", url: s.cellar }) }]]) {
      const r = await fetch(s.base + where, { ...options, headers });
      assert.equal(r.status, 403, where);
      assert.equal(JSON.parse(await r.text()).error.code, "DM_REQUIRED", where);
    }
  // the setup files are in no folder the server serves
  for (const where of ["/content/content/map-configs/00-start.json", "/map-configs/" + path.basename(s.overrideFile(HALL)), "/map-uploads/..%2Fmap-configs%2F" + path.basename(s.overrideFile(HALL))]) {
    const r = await fetch(s.base + where, { headers: { "x-connection": one.id } });
    assert.ok([403, 404].includes(r.status), where + ": " + r.status);
  }
});

test("today: a door worked in play is written into the room's setup, so a setup being edited meanwhile is out of date", { timeout: 120000 }, async t => {
  const s = await table(t), [one] = await s.players();
  const opened = await s.setup(HALL);
  assert.equal(fs.existsSync(s.overrideFile(HALL)), false);
  await workDoor(s, one, "open");
  const now = await s.setup(HALL);
  assert.equal(now.source, "override", "the game now has a setup of its own for the campaign's room");
  assert.ok(fs.existsSync(s.overrideFile(HALL)));
  assert.notEqual(now.revision, opened.revision);
  const save = body => s.asDM("/api/map-configuration", { method: "POST", body: JSON.stringify({ type: "save", url: HALL, configuration: opened.configuration, ...body }) });
  const stale = await save({ revision: opened.revision });
  assert.deepEqual([stale.status, (await stale.json()).error.code], [409, "ROOM_REVISION_CONFLICT"]);
  // the revision is optional: a save without one puts the door back as it was drawn
  assert.equal((await save({})).status, 200);
  assert.equal((await s.setup(HALL)).configuration.vision.doors[0].state, "closed");
  // loading a setup file never compares one
  const file = await (await s.asDM("/api/map-setups/export")).text();
  await workDoor(s, one, "open");
  assert.equal((await s.setup(HALL)).configuration.vision.doors[0].state, "open");
  assert.equal((await s.asDM("/api/map-setups/import?step=apply", { method: "POST", body: file })).status, 200);
  assert.equal((await s.setup(HALL)).configuration.vision.doors[0].state, "closed");
});

test("today: an uploaded map's picture is open to anybody who has its address", { timeout: 120000 }, async t => {
  const s = await table(t), [one] = await s.players();
  const r = await fetch(s.base + s.cellar);
  assert.equal(r.status, 200);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), png(800, 800));
  const catalog = await (await fetch(s.base + "/api/catalog", { headers: { "x-connection": one.id } })).text();
  assert.ok(catalog.includes(s.cellar), "and every player is told the address, also one whose hero is in another room");
});
