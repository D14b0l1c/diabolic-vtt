// Run from repository root: node --test --test-concurrency=1 app/tests/performance/*.test.js
// The map builder at its largest, and beside a game (docs/map-builder-release.md): how long an edit of a drawing with nearly 10,000
// things takes to be saved, and what players notice while a DM draws and puts rooms in the game: six heroes in two rooms.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("node:zlib");
const { assuranceServer, mapUrl, stats, baseline, sheet, performance } = require("./assurance-kit.js");

const T = 1024, P = "/api/map-projects", ROOMS = [mapUrl("00 Start"), mapUrl("01 Cellar")], TARGET = { editP95: 250, slower: 1.1, noiseMs: 5 };
function png(side) {
  const chunk = (type, data) => { const d = Buffer.concat([Buffer.from(type), data]), n = Buffer.alloc(4), crc = Buffer.alloc(4); n.writeUInt32BE(data.length); crc.writeUInt32BE(zlib.crc32 ? zlib.crc32(d) : 0); return Buffer.concat([n, d, crc]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(side, 0); head.writeUInt32BE(side, 4); head[8] = 8;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(Buffer.alloc((side + 1) * side))), chunk("IEND", Buffer.alloc(0))]);
}
async function drawer(t, rooms) {
  const s = await assuranceServer(t, { rooms, env: { MAP_BUILDER: "1" } }), dm = await s.screen("dm", "Test DM"), id = (dm.hello || dm.messages.find(m => m.type === "hello")).you.connection;
  const call = async (p, b, bytes) => { const r = await fetch(s.base + P + p, { method: "POST", headers: { "x-connection": id }, body: bytes || JSON.stringify(b) }), j = await r.json(); assert.ok(r.status < 300, p + " " + JSON.stringify(j).slice(0, 300)); return j; };
  const project = "/" + (await call("", { operationId: "p", name: "Speed" })).id, boards = {};
  const board = async (name, side) => { boards[name] = { id: (await call(project + "/boards", { operationId: name, name, grid: { columns: side, rows: side, feetPerSquare: 5, pixelsPerSquare: 60 } })).id, revision: 0, n: 0, side }; await send(name, [{ type: "setPacks", packRefs: [{ id: "harbor-kit", version: "1.0.0" }] }]); };
  const send = async (name, commands) => { const b = boards[name], from = performance.now(); b.revision = (await call(project + "/commands", { operationId: "c" + b.revision, expectedRevision: b.revision, boardId: b.id, commands })).revision; return performance.now() - from; };
  const barrels = (name, n) => Array.from({ length: n }, () => { const b = boards[name], i = b.n++, w = b.side - 1; return { type: "addEntity", entity: { id: "p" + i, kind: "prop", layerId: "furniture", at: [(i % w) * T + 512, (Math.floor(i / w) % w) * T + 512], asset: "harbor-kit/barrel" } }; });
  const publish = (name, picture) => call(project + "/publish?" + new URLSearchParams({ operationId: "put" + boards[name].revision, boardId: boards[name].id, expectedRevision: boards[name].revision }), null, picture);
  return { s, dm, board, send, barrels, publish };
}

test("an edit of the largest drawings is saved in time", { timeout: 120000 }, async t => {
  const d = await drawer(t, ["00 Start"]);
  for (const size of [0, 5000, 9900]) {
    const name = "b" + size; await d.board(name, 120); for (let n = size; n > 0; n -= 2000) await d.send(name, d.barrels(name, Math.min(n, 2000)));
    const took = []; for (let i = 0; i < 60; i++) took.push(await d.send(name, d.barrels(name, 1))); const r = stats(took);
    baseline(t, "edit-with-" + size + "-things", r); assert.ok(r.p95 < TARGET.editP95, size + " things: p95 " + r.p95 + " ms");
  }
});

test("six heroes in two rooms hardly notice a DM who draws and puts rooms in the game", { timeout: 180000 }, async t => {
  const d = await drawer(t, ["00 Start", "01 Cellar"]), { s, dm } = d, players = []; await d.board("House", 60); await d.send("House", d.barrels("House", 2000)); await d.board("Shed", 60);
  for (let i = 1; i <= 6; i++) { await s.dm({ type: "sheet", owner: "Player " + i, sheet: sheet("hero-00" + i, "Hero " + i) }); await s.dm({ type: "add", name: "Ghoul " + i, kind: "monster", map: ROOMS[i % 2], x: .5, y: .1 * i, hpMax: 10, url: "" }); const c = await s.screen("player", "Player " + i); await c.play("hero-00" + i); players.push(c); }
  await s.sync(dm, ...players); const ghouls = dm.state().tokens.filter(k => /^Ghoul/.test(k.name)).map(k => k.id); assert.equal(ghouls.length, 6);
  const moves = async n => { const out = []; for (let i = 0; i < n; i++) { const from = performance.now(), told = dm.next(m => m.type === "state"); await s.dm({ type: "move", id: ghouls[i % 6], x: .05 + (i % 18) * .05, y: .1 * (i % 6 + 1) }); out.push((await told).at - from); await new Promise(r => setTimeout(r, 10)); } return stats(out); };
  await moves(60); // warm
  const picture = png(3600), alone = [], beside = []; let puts = 0;
  // turn and turn about, so that a busy machine weighs on both alike
  for (let round = 0; round < 4; round++) {
    alone.push(await moves(100)); let going = true; const work = (async () => { while (going) { await d.send("House", d.barrels("House", 1)); await new Promise(r => setTimeout(r, 400)); if (++puts % 6 === 0) { await d.send("Shed", d.barrels("Shed", 1)); await d.publish("Shed", picture); } } })();
    beside.push(await moves(100)); going = false; await work;
  }
  const best = list => Math.min(...list.map(r => r.p95)), a = best(alone), b = best(beside); baseline(t, "moves-alone", alone); baseline(t, "moves-while-drawing", beside); t.diagnostic("p95 " + a + " ms alone, " + b + " ms while drawing");
  assert.ok(b <= Math.max(a * TARGET.slower, a + TARGET.noiseMs), "p95 " + a + " ms alone, " + b + " ms while the DM draws");
});
