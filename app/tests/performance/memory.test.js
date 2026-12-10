// Run from repository root: node --test --test-concurrency=1 app/tests/performance/*.test.js
// Memory baseline: the server's own memory (after a full garbage collection, asked of the server through probe.js) when it has
// just started, once a table is set up, after a long evening's worth of actions, and after screens have come and gone many
// times. Memory may grow with what the game holds, but not without bound: the chat, rolls and effects are kept to a fixed
// number, and a screen that leaves leaves nothing behind.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { assuranceServer, mapUrl, baseline, mb, sheet } = require("./assurance-kit.js");

const HALL = mapUrl("00 Start");
const TARGET = { startedHeapMB: 96, sessionGrowthMB: 32, churnGrowthMB: 8, rssMB: 384 };

test("memory: a long session and many screens coming and going leave the server's memory bounded", { timeout: 180000 }, async t => {
  const s = await assuranceServer(t);
  const started = await s.memory();
  const dm = await s.screen("dm", "Test DM");
  await s.dm({ type: "grid", url: HALL, cols: 20 });
  for (let i = 1; i <= 6; i++) await s.dm({ type: "sheet", owner: "Player " + i, sheet: sheet("hero-00" + i, "Hero " + i) });
  for (let i = 1; i <= 40; i++) await s.dm({ type: "add", name: "Ghoul " + i, kind: "monster", map: HALL, x: (i % 20) / 20 + 0.025, y: Math.floor(i / 20) / 20 + 0.5, hpMax: 10, url: "" });
  const players = [];
  for (let i = 1; i <= 6; i++) players.push(await s.screen("player", "Player " + i));
  await s.sync(dm, ...players);
  const tableUp = await s.memory();

  // an evening: 2000 actions (moves, chat lines and dice rolls), ten at a time
  const ghouls = dm.state().tokens.filter(k => /^Ghoul /.test(k.name));
  for (let n = 0; n < 2000; n += 10) {
    await Promise.all(Array.from({ length: 10 }, (_, j) => {
      const i = n + j;
      if (i % 3 === 0) return s.dm({ type: "move", id: ghouls[i % ghouls.length].id, x: 0.025 + (i % 20) * 0.05, y: 0.3 });
      if (i % 3 === 1) return s.dm({ type: "chat", text: "a line of the evening, number " + i + " ".repeat(i % 50) });
      return s.dm({ type: "roll", expr: "1d20+" + (i % 7), label: "check " + i });
    }));
  }
  await s.sync(dm, ...players);
  const afterSession = await s.memory();
  // the chat is kept to its last 300 lines however long the evening is
  const saved = JSON.parse(await (await fetch(s.base + "/api/v1/game/state", { headers: { "x-connection": dm.id } })).text());
  assert.ok(saved.chat.length <= 300, "the chat is bounded: " + saved.chat.length);

  // 300 screens come and go (some leave cleanly, some vanish mid-stream)
  for (let n = 0; n < 300; n += 20) {
    const batch = await Promise.all(Array.from({ length: 20 }, (_, j) => s.screen(j % 2 ? "player" : "dm", "Visitor " + ((n + j) % 40))));
    for (const c of batch) c.close();
  }
  const health = await (async () => { for (let i = 0; i < 200; i++) { const h = await s.health(); if (h.clients === 8) return h; await new Promise(r => setTimeout(r, 25)); } return s.health(); })();
  assert.equal(health.clients, 8, "every screen that left is gone from the server (7 screens and the actions' DM connection)");
  const afterChurn = await s.memory();

  const m = u => ({ heapMB: mb(u.heapUsed), rssMB: mb(u.rss), externalMB: mb(u.external) });
  const results = { started: m(started), tableUp: m(tableUp), after2000Actions: m(afterSession), after300Screens: m(afterChurn), stateKB: Math.round(JSON.stringify(saved).length / 1024) };
  baseline(t, "memory", results);
  assert.ok(mb(started.heapUsed) <= TARGET.startedHeapMB, `heap at start ${mb(started.heapUsed)} MB is over ${TARGET.startedHeapMB} MB`);
  assert.ok(mb(afterSession.heapUsed - tableUp.heapUsed) <= TARGET.sessionGrowthMB, `the session grew the heap by ${mb(afterSession.heapUsed - tableUp.heapUsed)} MB`);
  assert.ok(mb(afterChurn.heapUsed - afterSession.heapUsed) <= TARGET.churnGrowthMB, `300 screens grew the heap by ${mb(afterChurn.heapUsed - afterSession.heapUsed)} MB`);
  assert.ok(mb(afterChurn.rss) <= TARGET.rssMB, `resident memory ${mb(afterChurn.rss)} MB is over ${TARGET.rssMB} MB`);
  assert.ok(s.alive(), s.output);
});
