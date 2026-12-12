// Run from repository root: node --test --test-concurrency=1 app/tests/performance/*.test.js
// Map rendering baseline, server side: everything a screen needs before it can draw a room. The first page load (page, engine
// bundle, catalog, the first event-stream message), and the cost of runtime vision: a room with a wall maze, lights and doors
// where each player's screen is sent only what its hero sees, measured as the time for a move to reach every screen with vision
// on against the same room with vision off. Drawing in the browser is measured by hand (docs/system-acceptance-plan.md).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { assuranceServer, mapUrl, stats, baseline, sheet, performance } = require("./assurance-kit.js");

const HALL = mapUrl("00 Start");
const DM = { "X-Role": "dm", "X-Name": "Test DM" };
const PLAYERS = 4, ROUNDS = 30;
const TARGET = { firstLoadMs: 1500, visionMoveP95: 250, visionMoveMax: 1500, helloKB: 1024, pictureMs: 2000 };

const seg = (ax, ay, bx, by) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by } });
// a maze of short walls: every other grid line of a 10 x 10 room, with gaps (the doorways): 111 walls
function maze() {
  const walls = [];
  for (let i = 1; i < 10; i++) for (let j = 0; j < 10; j++) {
    if ((i + j) % 3 === 0) continue; // a gap
    walls.push(seg(i / 10, j / 10, i / 10, (j + 1) / 10));
    if ((i * j) % 4 !== 1) walls.push(seg(j / 10, i / 10, (j + 1) / 10, i / 10));
  }
  return walls;
}
const envelope = walls => ({ version: 1, map: HALL, vision: { ambient: "bright", walls, doors: [], windows: [], lights: [] }, doorIds: [], lightIds: [] });

async function room(t) {
  const s = await assuranceServer(t);
  const dm = await s.screen("dm", "Test DM");
  await s.dm({ type: "grid", url: HALL, cols: 20 });
  for (let i = 1; i <= PLAYERS; i++) await s.dm({ type: "sheet", owner: "Player " + i, sheet: sheet("hero-00" + i, "Hero " + i) });
  for (let i = 1; i <= 30; i++) await s.dm({ type: "add", name: "Ghoul " + i, kind: "monster", map: HALL, x: ((i * 7) % 20) / 20 + 0.025, y: ((i * 11) % 20) / 20 + 0.025, hpMax: 10, url: "" });
  const config = async body => {
    const r = await fetch(s.base + "/api/map-configuration", { method: "POST", headers: { ...DM, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    assert.equal(r.status, 200, body.type + ": " + await r.text());
  };
  const players = [];
  for (let i = 1; i <= PLAYERS; i++) { const c = await s.screen("player", "Player " + i); await c.play("hero-00" + i); players.push(c); }
  const screens = [dm, ...players];
  await s.sync(...screens);
  const token = name => dm.state().tokens.find(k => k.name === name);
  for (let i = 1; i <= PLAYERS; i++) await s.dm({ type: "move", id: token("Hero " + i).id, x: 0.05 + i * 0.2, y: 0.05 });
  await s.sync(...screens);
  return { s, dm, players, screens, token, config };
}

// moves of one ghoul across the room; each timed until every screen has been sent its new state (a player whose hero cannot
// see the ghoul is still sent a state message, without it)
async function moves(s, screens, id, rounds) {
  const out = [];
  for (let r = 0; r < rounds; r++) {
    const x = 0.025 + (r % 20) * 0.05, arrivals = screens.map(c => c.next(m => m.type === "state")), start = performance.now();
    await s.dm({ type: "move", id, x, y: 0.525 });
    out.push(Math.max(...(await Promise.all(arrivals)).map(m => m.at)) - start);
  }
  return out;
}

const timedGet = async (s, p) => { const start = performance.now(), r = await fetch(s.base + p), b = Buffer.from(await r.arrayBuffer()); return { status: r.status, ms: performance.now() - start, kb: Math.round(b.length / 102.4) / 10 }; };
// ten first loads in a row: the page, the engine bundle, the catalog and the event stream's first message
async function firstLoads(t, s, name, role = "player") {
  const page = [], bundle = [], catalog = [], hello = [];
  let sizes;
  for (let i = 0; i < 10; i++) {
    const p = await timedGet(s, "/"), b = await timedGet(s, "/engine/bundle.js"), c = await timedGet(s, "/api/catalog");
    assert.deepEqual([p.status, b.status, c.status], [200, 200, 200]);
    const start = performance.now(), screen = await s.screen(role, "Loader " + i);
    hello.push(performance.now() - start); screen.close();
    page.push(p.ms); bundle.push(b.ms); catalog.push(c.ms);
    sizes = { pageKB: p.kb, bundleKB: b.kb, catalogKB: c.kb, helloKB: Math.round(screen.hello.size / 102.4) / 10 };
  }
  const first = page.map((_, i) => page[i] + bundle[i] + catalog[i] + hello[i]);
  const results = { pageMs: stats(page), bundleMs: stats(bundle), catalogMs: stats(catalog), helloMs: stats(hello), firstLoadMs: stats(first), ...sizes };
  baseline(t, name, results);
  assert.ok(results.firstLoadMs.p95 <= TARGET.firstLoadMs, `first load p95 ${results.firstLoadMs.p95} ms is over ${TARGET.firstLoadMs} ms`);
  assert.ok(sizes.helloKB <= TARGET.helloKB, `first message ${sizes.helloKB} KB is over ${TARGET.helloKB} KB`);
  return results;
}

test("map rendering: a first page load is quick and its first message small", { timeout: 60000 }, async t => {
  const s = await assuranceServer(t);
  await firstLoads(t, s, "first-load");
  // the engine bundle is kept by the browser: the next load asks and is told nothing changed
  const etag = (await fetch(s.base + "/engine/bundle.js")).headers.get("etag");
  assert.ok(etag);
  assert.equal((await fetch(s.base + "/engine/bundle.js", { headers: { "If-None-Match": etag } })).status, 304);
});

test("map rendering: the shipped Halloween campaign loads, and every room's picture is sent in time", { timeout: 120000 }, async t => {
  const s = await assuranceServer(t, { campaign: "halloween-haunted-mansion", env: { GAME_TITLE: "Halloween Haunted Mansion" } });
  await firstLoads(t, s, "first-load-halloween", "dm");
  // the DM's catalog and content key: a player is sent a lair's map only once it is revealed
  const dm = await s.screen("dm", "Test DM"), maps = dm.hello.catalog.maps, key = dm.hello.you.contentKey;
  dm.close();
  assert.ok(Array.isArray(maps) && maps.length >= 10, "the campaign's rooms are in the DM's catalog");
  assert.match(String(key), /^[0-9a-f]{64}$/, "the DM's screen is told its content key");
  const pictures = [];
  for (const m of maps) { const r = await timedGet(s, m.url + "?ck=" + key); assert.equal(r.status, 200, m.url); pictures.push(r); }
  const largest = pictures.reduce((a, b) => (b.kb > a.kb ? b : a));
  const results = { rooms: maps.length, totalMB: Math.round(pictures.reduce((n, p) => n + p.kb, 0) / 102.4) / 10, largestKB: largest.kb, largestMs: Math.round(largest.ms), pictureMs: stats(pictures.map(p => p.ms)) };
  baseline(t, "halloween-room-pictures", results);
  assert.ok(results.pictureMs.max <= TARGET.pictureMs, `a room picture took ${results.pictureMs.max} ms`);
});

test("map rendering: runtime vision in a 111-wall maze keeps every screen in time", { timeout: 120000 }, async t => {
  const { s, dm, players, screens, token, config } = await room(t);
  const ghoul = token("Ghoul 1").id;
  const off = await moves(s, screens, ghoul, ROUNDS);
  const walls = maze();
  assert.equal(walls.length, 111);
  await config({ type: "save", url: HALL, configuration: envelope(walls) });
  await config({ type: "toggle", url: HALL, enabled: true });
  await s.sync(...screens);
  assert.ok(players.some(c => c.state().sight), "vision is applied to the players' screens");
  const on = await moves(s, screens, ghoul, ROUNDS);
  // vision really hides tokens: some player does not see every ghoul
  assert.ok(players.some(c => c.state().tokens.length < dm.state().tokens.length), "a wall hides something from someone");
  const sightKB = Math.max(...players.map(c => c.messages.filter(m => m.type === "state").at(-1).size)) / 1024;
  const results = { walls: walls.length, tokens: dm.state().tokens.length, screens: screens.length, visionOffMs: stats(off), visionOnMs: stats(on), playerStateKB: Math.round(sightKB * 10) / 10 };
  baseline(t, "vision-room", results);
  assert.ok(results.visionOnMs.p95 <= TARGET.visionMoveP95, `vision on: p95 ${results.visionOnMs.p95} ms is over ${TARGET.visionMoveP95} ms`);
  assert.ok(results.visionOnMs.max <= TARGET.visionMoveMax, `vision on: slowest ${results.visionOnMs.max} ms is over ${TARGET.visionMoveMax} ms`);
  assert.ok(s.alive(), s.output);
});
