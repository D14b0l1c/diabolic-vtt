// Run from repository root: node --test --test-concurrency=1 app/tests/performance/*.test.js
// Elevation baseline (Phase 12, for the Phase 16 height work), on a server of its own: a room with ledges, a ramp, 80 low walls
// of many heights and lights hung at a height, 40 monsters and four heroes, vision on, four player screens.
//  - many tokens moving: every monster in turn, each move timed until all five screens have it, with heights against the
//    very same room with every height taken out;
//  - heroes climbing on and off the ledges, sent by their players, and lifted into the air by the DM;
//  - a long session in that room: three blocks of 500 actions (monster and hero moves, flights, rolls, chat). The server's
//    memory after each block must level off: what the game holds is bounded, so the later blocks may not keep adding.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { assuranceServer, mapUrl, stats, baseline, mb, sheet, performance } = require("./assurance-kit.js");

const HALL = mapUrl("00 Start");
const DM = { "X-Role": "dm", "X-Name": "Test DM" };
const PLAYERS = 4, MONSTERS = 40, BLOCK = 500, BLOCKS = 3;
const TARGET = { moveP95: 250, moveMax: 1500, heightCostP95Ratio: 3, firstBlockGrowthMB: 32, laterBlockGrowthMB: 8, rssMB: 384 };

const p = (x, y) => ({ x, y }), seg = (ax, ay, bx, by, extra = {}) => ({ a: p(ax, ay), b: p(bx, by), ...extra });
const box = (x, y, w, h) => [p(x, y), p(x + w, y), p(x + w, y + h), p(x, y + h)];
const flat = { difficultTerrain: false, obscured: false, hazard: false };
// 80 low walls (3 to 15 ft), 6 ledges (10 to 35 ft), a ramp up to the first, two lamps hung at 8 and 12 ft
function setup(heights = true) {
  const walls = [];
  for (let i = 0; i < 80; i++) {
    const x = 0.04 + (i % 10) * 0.095, y = 0.12 + Math.floor(i / 10) * 0.1;
    walls.push(seg(x, y, x + 0.04, y + (i % 2 ? 0.02 : 0), heights ? { height: 3 + (i * 7) % 13 } : {}));
  }
  const terrain = [];
  for (let i = 0; i < 6; i++) terrain.push({ points: box(0.05 + i * 0.16, 0.6, 0.1, 0.15), ...flat, label: "Ledge " + (i + 1), ...(heights ? { elevation: 10 + i * 5 } : {}) });
  if (heights) terrain.push({ points: box(0.05, 0.8, 0.1, 0.1), ...flat, slope: { toward: "up", fromFt: 0, toFt: 10 } });
  const lights = [{ position: p(0.3, 0.3), brightFeet: 20, dimFeet: 40, ...(heights ? { heightFt: 8 } : {}) }, { position: p(0.7, 0.7), brightFeet: 20, dimFeet: 40, ...(heights ? { heightFt: 12 } : {}) }];
  return { version: 1, map: HALL, vision: { ambient: "dim", walls, doors: [], windows: [], lights }, doorIds: [], lightIds: ["lamp-low", "lamp-high"], terrain: heights ? terrain : [] };
}

async function room(t) {
  const s = await assuranceServer(t);
  const dm = await s.screen("dm", "Test DM");
  const config = async body => {
    const r = await fetch(s.base + "/api/map-configuration", { method: "POST", headers: { ...DM, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    assert.equal(r.status, 200, body.type + ": " + await r.text());
  };
  await s.dm({ type: "grid", url: HALL, cols: 20 });
  await s.dm({ type: "autoFight", on: false }); // timing only: the monsters in view would start a fight that refuses the players' moves
  for (let i = 1; i <= PLAYERS; i++) await s.dm({ type: "sheet", owner: "Player " + i, sheet: sheet("hero-00" + i, "Hero " + i, { darkvision: 60 }) });
  for (let i = 1; i <= MONSTERS; i++) await s.dm({ type: "add", name: "Ghoul " + i, kind: "monster", map: HALL, x: 0.025 + ((i * 7) % 20) * 0.05, y: 0.025 + ((i * 11) % 20) * 0.05, hpMax: 10, url: "" });
  const players = [];
  for (let i = 1; i <= PLAYERS; i++) { const c = await s.screen("player", "Player " + i); await c.play("hero-00" + i); players.push(c); }
  const screens = [dm, ...players];
  await s.sync(...screens);
  const token = name => dm.state().tokens.find(k => k.name === name);
  for (let i = 1; i <= PLAYERS; i++) await s.dm({ type: "move", id: token("Hero " + i).id, x: 0.025 + i * 0.2, y: 0.525 });
  await s.sync(...screens);
  return { s, dm, players, screens, token, config };
}

// every monster in turn, each move timed until every screen has been sent its new state
async function moves(s, screens, ids, rounds) {
  const out = [];
  for (let r = 0; r < rounds; r++) {
    const id = ids[r % ids.length], x = 0.025 + ((r * 3) % 20) * 0.05, y = 0.025 + ((r * 7) % 20) * 0.05;
    const arrivals = screens.map(c => c.next(m => m.type === "state")), start = performance.now();
    await s.dm({ type: "move", id, x, y });
    out.push(Math.max(...(await Promise.all(arrivals)).map(m => m.at)) - start);
  }
  return out;
}

test("elevation: many tokens moving in a room with heights and low walls keep every screen in time", { timeout: 180000 }, async t => {
  const { s, dm, players, screens, token, config } = await room(t);
  const ghouls = Array.from({ length: MONSTERS }, (_, i) => token("Ghoul " + (i + 1)).id);
  // the same room without heights first, then with them
  await config({ type: "save", url: HALL, configuration: setup(false) });
  await config({ type: "toggle", url: HALL, enabled: true });
  await s.sync(...screens);
  const flatMs = await moves(s, screens, ghouls, 2 * MONSTERS);
  await config({ type: "save", url: HALL, configuration: setup(true) });
  await s.sync(...screens);
  assert.ok(players.every(c => c.state().sight), "vision is applied to every player's screen");
  const heightMs = await moves(s, screens, ghouls, 2 * MONSTERS);
  // heroes climb onto the ledges and step off them, each sent by the hero's own player; the DM lifts them into the air
  const climbs = [];
  for (let r = 0; r < 24; r++) {
    const i = 1 + (r % PLAYERS), id = token("Hero " + i).id, start = performance.now();
    const a = r % 3 === 0 ? { type: "move", id, x: 0.1 + (i - 1) * 0.16, y: 0.675 } : r % 3 === 1 ? { type: "move", id, x: 0.1 + (i - 1) * 0.16, y: 0.525 } : { type: "tokenFly", id, feet: r % 2 ? 20 : null };
    // a hero with no flying speed is lifted by the DM (a player may fly only a hero that has one)
    const [status, text] = a.type === "tokenFly" ? await s.action(a) : await s.action(a, "Player " + i, "player");
    assert.ok(status === 200 || status === 204, a.type + ": " + status + " " + text);
    climbs.push(performance.now() - start);
  }
  await s.sync(...screens);
  // players are sent no heights of the room (only their own hero's ground)
  for (const c of players) assert.doesNotMatch(c.messages.map(m => JSON.stringify(m)).join("\n"), /Ledge \d|"elevation"|"slope"/, c.name);
  const results = { walls: 80, ledges: 6, tokens: dm.state().tokens.length, screens: screens.length,
    flatRoomMs: stats(flatMs), heightsRoomMs: stats(heightMs), heroClimbFlyMs: stats(climbs),
    playerStateKB: Math.round(Math.max(...players.map(c => c.messages.filter(m => m.type === "state").at(-1).size)) / 102.4) / 10 };
  baseline(t, "elevation-room", results);
  assert.ok(results.heightsRoomMs.p95 <= TARGET.moveP95, `heights: p95 ${results.heightsRoomMs.p95} ms is over ${TARGET.moveP95} ms`);
  assert.ok(results.heightsRoomMs.max <= TARGET.moveMax, `heights: slowest ${results.heightsRoomMs.max} ms is over ${TARGET.moveMax} ms`);
  assert.ok(results.heroClimbFlyMs.p95 <= TARGET.moveP95, `climbing and flying: p95 ${results.heroClimbFlyMs.p95} ms`);
  // heights may cost more, but not out of all proportion (a floor of 20 ms keeps a quick machine's noise out of the ratio)
  assert.ok(results.heightsRoomMs.p95 <= Math.max(20, results.flatRoomMs.p95) * TARGET.heightCostP95Ratio,
    `heights made a move ${results.heightsRoomMs.p95} ms against ${results.flatRoomMs.p95} ms without`);
  assert.ok(s.alive(), s.output);
});

test("elevation: a long session in a room with heights levels off in memory", { timeout: 600000 }, async t => {
  const { s, dm, players, screens, token, config } = await room(t);
  await config({ type: "save", url: HALL, configuration: setup(true) });
  await config({ type: "toggle", url: HALL, enabled: true });
  await s.sync(...screens);
  const ghouls = Array.from({ length: MONSTERS }, (_, i) => token("Ghoul " + (i + 1)).id), heroes = Array.from({ length: PLAYERS }, (_, i) => token("Hero " + (i + 1)).id);
  const before = await s.memory(), after = [], blockMs = [];
  for (let b = 0; b < BLOCKS; b++) {
    const start = performance.now();
    for (let n = 0; n < BLOCK; n += 10) {
      await Promise.all(Array.from({ length: 10 }, (_, j) => {
        const i = b * BLOCK + n + j, h = i % PLAYERS;
        switch (i % 6) {
          case 0: case 1: return s.dm({ type: "move", id: ghouls[i % MONSTERS], x: 0.025 + (i % 20) * 0.05, y: 0.025 + ((i * 3) % 20) * 0.05 });
          case 2: return s.action({ type: "move", id: heroes[h], x: 0.1 + h * 0.16, y: i % 4 < 2 ? 0.675 : 0.525 }, "Player " + (h + 1), "player");
          case 3: return s.action({ type: "tokenFly", id: heroes[h], feet: i % 4 < 2 ? 25 : null }); // the DM lifts a hero with no flying speed
          case 4: return s.action({ type: "roll", expr: "1d20+" + (i % 5), label: "check " + i }, "Player " + (h + 1), "player");
          default: return s.dm({ type: "chat", text: "line " + i + " ".repeat(i % 40) });
        }
      }));
    }
    await s.sync(...screens);
    blockMs.push(performance.now() - start);
    after.push(await s.memory());
  }
  const heap = u => mb(u.heapUsed);
  const growth = [heap(after[0]) - heap(before), ...after.slice(1).map((u, i) => heap(u) - heap(after[i]))].map(x => Math.round(x * 10) / 10);
  const results = { actions: BLOCK * BLOCKS, heapMB: [heap(before), ...after.map(heap)], growthPerBlockMB: growth, rssMB: mb(after.at(-1).rss),
    actionsPerSecond: blockMs.map(ms => Math.round(BLOCK / (ms / 1000))) };
  baseline(t, "elevation-long-session", results);
  assert.ok(growth[0] <= TARGET.firstBlockGrowthMB, `the first block grew the heap by ${growth[0]} MB`);
  for (const [i, g] of growth.slice(1).entries()) assert.ok(g <= TARGET.laterBlockGrowthMB, `block ${i + 2} grew the heap by ${g} MB: memory is not levelling off`);
  assert.ok(results.rssMB <= TARGET.rssMB, `resident memory ${results.rssMB} MB is over ${TARGET.rssMB} MB`);
  const h = await s.health();
  assert.equal(h.ok, true);
  assert.equal(h.clients, screens.length + 1, "every screen and the actions' DM connection, nothing else");
  assert.ok(s.alive(), s.output);
});
