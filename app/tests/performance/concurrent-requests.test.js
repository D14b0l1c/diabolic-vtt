// Run from repository root: node --test --test-concurrency=1 app/tests/performance/*.test.js
// Concurrent requests baseline: 16 clients at once, each sending a mix of what a table's browsers ask for (the page, the
// engine bundle, the catalog, health, a token picture, a player's chat line and a move), while eight screens stay connected
// and receive every change. Every request must be answered correctly; the throughput and latency are the baseline.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { assuranceServer, mapUrl, stats, baseline, sheet, performance } = require("./assurance-kit.js");

const HALL = mapUrl("00 Start");
const CLIENTS = 16, REQUESTS = 640;
// perSecond is the floor a run must meet (a busy shared host measured about 100); the target on a quiet host is 100 or more
const TARGET = { p95: 500, max: 3000, perSecond: 50 };

test("concurrent requests: 640 mixed requests from 16 clients are all answered, quickly", { timeout: 120000 }, async t => {
  const s = await assuranceServer(t);
  const dm = await s.screen("dm", "Test DM");
  await s.dm({ type: "grid", url: HALL, cols: 20 });
  for (let i = 1; i <= 6; i++) await s.dm({ type: "sheet", owner: "Player " + i, sheet: sheet("hero-00" + i, "Hero " + i) });
  const screens = [dm];
  for (let i = 1; i <= 7; i++) screens.push(await s.screen("player", "Player " + i));
  await s.sync(...screens);
  const heroes = Array.from({ length: 6 }, (_, i) => dm.state().tokens.find(k => k.name === "Hero " + (i + 1)));

  const kinds = [
    ["page", () => fetch(s.base + "/"), 200],
    ["bundle", () => fetch(s.base + "/engine/bundle.js"), 200],
    ["catalog", () => fetch(s.base + "/api/catalog"), 200],
    ["health", () => fetch(s.base + "/api/health"), 200],
    ["picture", () => fetch(s.base + HALL), 200],
    ["chat", n => fetch(s.base + "/api/action", { method: "POST", body: JSON.stringify({ type: "chat", who: "Player " + (n % 6 + 1), role: "player", text: "busy " + n }) }), 204],
    ["move", n => fetch(s.base + "/api/action", { method: "POST", body: JSON.stringify({ type: "move", id: heroes[n % 6].id, who: "Player " + (n % 6 + 1), role: "player", x: 0.025 + (n % 20) * 0.05, y: 0.025 + (n % 6) * 0.05 }) }), 204],
    ["letter", n => fetch(s.base + "/letter/A-" + (n % 360) + ".svg"), 200],
  ];
  const times = Object.fromEntries(kinds.map(([k]) => [k, []])), all = [], wrong = [];
  let next = 0;
  const start = performance.now();
  await Promise.all(Array.from({ length: CLIENTS }, async () => {
    for (let n; (n = next++) < REQUESTS;) {
      const [kind, send, want] = kinds[n % kinds.length], at = performance.now();
      const r = await send(n); await r.arrayBuffer();
      const ms = performance.now() - at; times[kind].push(ms); all.push(ms);
      if (r.status !== want) wrong.push(kind + " " + r.status);
    }
  }));
  const seconds = (performance.now() - start) / 1000;
  assert.deepEqual(wrong, [], "every request was answered as it should be");
  await s.sync(...screens);
  const lines = dm.messages.filter(m => m.type === "chat" && /^busy /.test(m.entry.text)).length;
  assert.equal(lines, REQUESTS / kinds.length, "the DM's screen was sent every chat line");
  const results = { clients: CLIENTS, requests: REQUESTS, screens: screens.length, perSecond: Math.round(REQUESTS / seconds), allMs: stats(all),
    byKindP95: Object.fromEntries(Object.entries(times).map(([k, v]) => [k, stats(v).p95])) };
  baseline(t, "concurrent-requests", results);
  assert.ok(results.allMs.p95 <= TARGET.p95, `p95 ${results.allMs.p95} ms is over ${TARGET.p95} ms`);
  assert.ok(results.allMs.max <= TARGET.max, `slowest ${results.allMs.max} ms is over ${TARGET.max} ms`);
  assert.ok(results.perSecond >= TARGET.perSecond, `${results.perSecond} requests a second is under ${TARGET.perSecond}`);
  const health = await s.health();
  assert.equal(health.ok, true);
  assert.equal(health.clients, screens.length + 1, "no connection was lost or left behind (the screens and the DM connection actions are sent from)");
});
