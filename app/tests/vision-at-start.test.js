// Run from repository root: node --test app/tests/vision-at-start.test.js
// campaign.json "visionAtStart": true starts a new game with vision switched on for every map whose shipped room setup has a
// vision setup, and off for a map without one (an overview). Only a game being made is touched: the DM switches any map as
// before, and a game that is already saved keeps what it has. Without the switch, or with it false, every map starts off. A
// pack with no campaign.json (the Halloween pack, which ships room setups) starts with vision on, as with the switch.
// The games here are started from a small pack made for the test, so no large pack is copied.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Manifest = require("../engine/campaign-manifest.js");
const { server, fetchTimed: fetch, START_GAME_MS } = require("./server-test-kit");

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const base = { version: 1, ruleset: "5e-2014", id: "test-pack", title: "Test pack", features: {} };
const M = name => "/content/" + encodeURI("Lairs/images/" + name + " map.png");
const HALL = M("01 Hall"), CAVE = M("02 Cave"), OVERVIEW = M("03 Overview");
const setup = (map, vision) => JSON.stringify({ version: 1, map, vision: { ambient: "bright", walls: [], doors: [], windows: [], lights: [], ...vision }, doorIds: [], lightIds: (vision.lights || []).map((_, i) => "light-" + i) });

test("campaign.json visionAtStart: true or false as written, false when absent, and anything else is said and taken as false", () => {
  const warned = [], read = v => Manifest.normalizeManifest({ ...base, ...(v === undefined ? {} : { visionAtStart: v }) }, m => warned.push(m)).visionAtStart;
  assert.deepEqual([read(undefined), read(true), read(false)], [false, true, false]);
  assert.deepEqual(warned, []);
  assert.deepEqual([read("yes"), read(1), read(null)], [false, false, false]);
  assert.equal(warned.length, 3); assert.match(warned[0], /visionAtStart is neither true nor false; vision starts switched off\./);
});

// A pack with three maps: a hall whose setup has a wall, a cave whose setup has a light, and an overview with no setup at all.
// The game is started from the library, as the DM dashboard starts it.
async function table(t, manifest) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-vision-start-")), data = path.join(root, "data"), content = path.join(root, "content");
  const put = (rel, body) => { const f = path.join(content, ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
  fs.mkdirSync(data);
  for (const name of ["01 Hall", "02 Cave", "03 Overview"]) put("Lairs/images/" + name + " map.png", png);
  put("Lairs/01 Hall.md", "# Hall\n\nSize: 20 x 15 squares\n"); put("Lairs/02 Cave.md", "# Cave\n\nSize: 20 x 15 squares\n");
  put("content/map-configs/01-hall.json", setup(HALL, { walls: [{ a: { x: 0.1, y: 0.1 }, b: { x: 0.9, y: 0.1 } }] }));
  put("content/map-configs/02-cave.json", setup(CAVE, { ambient: "dark", lights: [{ position: { x: 0.5, y: 0.5 }, brightFeet: 20, dimFeet: 40 }] }));
  if (manifest) put("campaign.json", JSON.stringify(manifest));
  const s = server(t, { root, data, content });
  await s.start();
  return start(s, data);
}
async function start(s, data) {
  const [campaign] = await (await fetch(s.base + "/api/library/campaigns")).json();
  const made = await fetch(s.base + "/api/games", { timeoutMs: START_GAME_MS, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaign: campaign.ref, name: "Vision" }) });
  assert.equal(made.status, 201, await made.clone().text());
  const game = await made.json(), f = { s, data, game, file: path.join(data, "games", game.game.id, "state.json") };
  f.saved = () => JSON.parse(fs.readFileSync(f.file, "utf8"));
  f.dm = () => s.connect(s.base + "/api/events?role=dm&name=DM&gamekey=" + encodeURIComponent(game.dmKey), (res, done) => {
    let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => { rest += chunk; for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) { const line = rest.slice(0, i); if (line.startsWith("data: ")) { const m = JSON.parse(line.slice(6)); if (m.type === "hello") done(m); } } });
  });
  f.status = async (dm, map) => { const r = await fetch(s.base + "/api/map-configuration?map=" + encodeURIComponent(map), { headers: { "x-connection": dm.you.connection } }); assert.equal(r.status, 200); return r.json(); };
  f.toggle = async (dm, url, enabled) => (await fetch(s.base + "/api/map-configuration", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": dm.you.connection }, body: JSON.stringify({ type: "toggle", url, enabled }) })).status;
  return f;
}

test("with the switch a new game starts with vision on for the maps that have a setup and off for the one without; the DM still switches each", async t => {
  const f = await table(t, { ...base, visionAtStart: true });
  assert.deepEqual(f.saved().visionEnabled, { [HALL]: true, [CAVE]: true }, "saved with the new game");
  let dm = await f.dm();
  for (const [map, visionSetup, enabled] of [[HALL, true, true], [CAVE, true, true], [OVERVIEW, false, false]]) {
    const st = await f.status(dm, map);
    assert.deepEqual([st.visionSetup, st.enabled], [visionSetup, enabled], map);
  }
  assert.ok(!/Vision was left switched off/.test(f.s.output), f.s.output);
  // the DM switches one off; the game is now a saved game and a restart does not switch it on again
  assert.equal(await f.toggle(dm, HALL, false), 200);
  assert.equal((await f.status(dm, HALL)).enabled, false);
  assert.deepEqual(f.saved().visionEnabled, { [CAVE]: true });
  await f.s.stop(); await f.s.start();
  dm = await f.dm();
  assert.deepEqual([(await f.status(dm, HALL)).enabled, (await f.status(dm, CAVE)).enabled, (await f.status(dm, OVERVIEW)).enabled], [false, true, false]);
  assert.deepEqual(f.saved().visionEnabled, { [CAVE]: true });
  assert.equal(await f.toggle(dm, HALL, true), 200);
  assert.equal((await f.status(dm, HALL)).enabled, true);
});
test("without the switch, or with it false, a new game starts with vision off everywhere, as before", async t => {
  for (const manifest of [{ ...base }, { ...base, visionAtStart: false }]) {
    const f = await table(t, manifest), dm = await f.dm();
    assert.deepEqual(f.saved().visionEnabled, {}, JSON.stringify(manifest));
    assert.ok(!("visionOn" in dm.state));
    assert.deepEqual([(await f.status(dm, HALL)).visionSetup, (await f.status(dm, HALL)).enabled], [true, false]);
    assert.equal(await f.toggle(dm, HALL, true), 200, "the DM switches it on by hand");
  }
});
test("a game saved before the switch was added keeps vision as it was", async t => {
  const f = await table(t, { ...base });
  assert.deepEqual(f.saved().visionEnabled, {});
  await f.s.stop();
  // the pinned copy of the pack this game runs on gets the switch; the saved game is not a new game
  const pinned = [];
  const walk = dir => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (e.name === "campaign.json") pinned.push(p); } };
  walk(f.data);
  assert.ok(pinned.length >= 1);
  for (const p of pinned) fs.writeFileSync(p, JSON.stringify({ ...JSON.parse(fs.readFileSync(p, "utf8")), visionAtStart: true }));
  await f.s.start();
  const dm = await f.dm();
  assert.ok(!("visionOn" in dm.state));
  assert.deepEqual([(await f.status(dm, HALL)).enabled, (await f.status(dm, CAVE)).enabled], [false, false]);
  assert.deepEqual(f.saved().visionEnabled, {});
});
// A pack with no campaign.json has no switch: its shipped room setups are played with vision, so a new game of it starts on.
test("a pack with room setups and no campaign.json starts with vision on for the maps that have a setup", async t => {
  const f = await table(t, null), dm = await f.dm();
  assert.deepEqual(f.saved().visionEnabled, { [HALL]: true, [CAVE]: true });
  assert.equal((await f.status(dm, OVERVIEW)).enabled, false, "a map without a setup stays off");
  assert.equal(await f.toggle(dm, HALL, false), 200, "the DM switches it off by hand");
});
// The Halloween pack is such a pack: it ships room setups and has no campaign.json.
test("the Halloween pack ships room setups and has no campaign.json, so a new game of it starts with vision on", () => {
  const halloween = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion");
  assert.ok(fs.readdirSync(path.join(halloween, "content", "map-configs")).some(n => n.endsWith(".json")), "it ships room setups");
  assert.ok(!fs.existsSync(path.join(halloween, "campaign.json")));
  assert.equal(Manifest.loadManifest(halloween, () => {}), null);
});

test("a pack without campaign.json starts with vision on, and so does its ZIP imported again", async t => {
  const f = await table(t), zip = Buffer.from(await (await fetch(f.s.base + "/api/library/export?ref=" + encodeURIComponent(f.game.game.campaign.ref))).arrayBuffer());
  assert.deepEqual(f.saved().visionEnabled, { [HALL]: true, [CAVE]: true });
  const done = await fetch(f.s.base + "/api/library/import", { method: "POST", headers: { "Content-Type": "application/zip" }, body: zip });
  assert.equal(done.status, 201, await done.clone().text());
  const ref = (await done.json()).campaign.ref, made = await fetch(f.s.base + "/api/games", { timeoutMs: START_GAME_MS, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaign: ref, name: "Copy", gamekey: f.game.dmKey, dmKey: f.game.dmKey }) });
  assert.equal(made.status, 201, await made.clone().text());
  const id = (await made.json()).game.id;
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(f.data, "games", id, "state.json"), "utf8")).visionEnabled, { [HALL]: true, [CAVE]: true });
});
