// Run from repository root: node --test --test-concurrency=1 app/tests/performance/*.test.js
// Multiplayer sync baseline: a table of one DM screen, six player screens (each playing its own hero) and a shared table
// screen. How long from the moment an action is sent until every one of the eight screens has it, for a DM token move,
// a player's own move and a chat line; and how large the state message each screen is sent is. The targets are in
// docs/system-acceptance-plan.md; the limits asserted here are those targets.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { assuranceServer, mapUrl, stats, baseline, sheet, performance } = require("./assurance-kit.js");

const HALL = mapUrl("00 Start");
const PLAYERS = 6, MONSTERS = 24, ROUNDS = 40;
// targets (docs/system-acceptance-plan.md): on one host, every screen has a change within these
const TARGET = { p95: 150, max: 1000, stateKB: 256 };

async function table(t) {
  const s = await assuranceServer(t);
  const dm = await s.screen("dm", "Test DM");
  await s.dm({ type: "grid", url: HALL, cols: 20 });
  await s.dm({ type: "autoFight", on: false }); // this measures sync alone: heroes and monsters share the room, and a fight would hold the players' moves
  for (let i = 1; i <= PLAYERS; i++) await s.dm({ type: "sheet", owner: "Player " + i, sheet: sheet("hero-00" + i, "Hero " + i) });
  for (let i = 1; i <= MONSTERS; i++) await s.dm({ type: "add", name: "Ghoul " + i, kind: "monster", map: HALL, x: (i % 10) / 10 + 0.05, y: Math.floor(i / 10) / 10 + 0.6, hpMax: 10, url: "" });
  const players = [];
  for (let i = 1; i <= PLAYERS; i++) { const c = await s.screen("player", "Player " + i); await c.play("hero-00" + i); players.push(c); }
  const shared = await s.screen("player", "Table");
  const screens = [dm, ...players, shared];
  await s.sync(...screens);
  const token = name => dm.state().tokens.find(k => k.name === name);
  return { s, dm, players, screens, token };
}

// one action, timed until every screen has a message that shows it
async function timed(screens, shows, send) {
  const arrivals = screens.map(c => c.next(shows));
  const start = performance.now();
  await send();
  const got = await Promise.all(arrivals);
  return Math.max(...got.map(m => m.at)) - start;
}
const movedTo = (id, x) => m => m.type === "state" && m.state.tokens.some(k => k.id === id && Math.abs(k.x - x) < 1e-9);

test("multiplayer sync: a DM move, a player's move and a chat line reach all eight screens in time", { timeout: 120000 }, async t => {
  const { s, dm, players, screens, token } = await table(t);
  const ghoul = token("Ghoul 1"), heroes = players.map((c, i) => token("Hero " + (i + 1)));
  assert.equal(screens.length, 8);
  assert.ok(ghoul && heroes.every(Boolean), "every token is on the table");

  const dmMove = [], playerMove = [], chatLine = [];
  for (let r = 0; r < ROUNDS; r++) {
    const x = 0.1 + (r % 16) * 0.05 + 0.025;
    dmMove.push(await timed(screens, movedTo(ghoul.id, x), () => s.dm({ type: "move", id: ghoul.id, x, y: 0.3 })));
    const i = r % PLAYERS, hx = 0.025 + ((r + i) % 18) * 0.05;
    playerMove.push(await timed(screens, movedTo(heroes[i].id, hx), async () => {
      const [status, text] = await s.action({ type: "move", id: heroes[i].id, x: hx, y: 0.025 + i * 0.04 }, "Player " + (i + 1), "player"); // a row each: a move onto another hero's square goes on to the next one
      assert.equal(status, 204, text);
    }));
    const text = "line " + r;
    chatLine.push(await timed(screens, m => m.type === "chat" && m.entry && m.entry.text === text, () => s.dm({ type: "chat", text })));
  }
  const sizes = Object.fromEntries([["dm", dm], ["player", players[0]], ["table", screens[7]]].map(([k, c]) => [k + "KB", Math.round(c.messages.filter(m => m.type === "state").at(-1).size / 1024 * 10) / 10]));
  const results = { screens: screens.length, tokens: dm.state().tokens.length, dmMoveMs: stats(dmMove), playerMoveMs: stats(playerMove), chatMs: stats(chatLine), stateMessage: sizes };
  baseline(t, "multiplayer-sync", results);
  for (const [what, st] of [["DM move", results.dmMoveMs], ["player move", results.playerMoveMs], ["chat", results.chatMs]]) {
    assert.ok(st.p95 <= TARGET.p95, `${what}: p95 ${st.p95} ms is over the ${TARGET.p95} ms target`);
    assert.ok(st.max <= TARGET.max, `${what}: slowest ${st.max} ms is over the ${TARGET.max} ms target`);
  }
  for (const [k, kb] of Object.entries(sizes)) assert.ok(kb <= TARGET.stateKB, `${k} state message ${kb} KB is over ${TARGET.stateKB} KB`);
  assert.ok(s.alive(), s.output);
});

test("multiplayer sync: every screen ends with the same token positions as the DM, in the order they were sent", { timeout: 60000 }, async t => {
  const { s, dm, players, screens, token } = await table(t);
  const ghoul = token("Ghoul 2");
  // 30 moves sent without waiting, as quickly as a DM can drag: no screen may end on an older one
  const xs = Array.from({ length: 30 }, (_, i) => 0.05 + i * 0.03);
  const start = performance.now();
  await Promise.all(xs.map(x => s.dm({ type: "move", id: ghoul.id, x, y: 0.4 })));
  await s.sync(...screens);
  const settled = performance.now() - start;
  const finalX = dm.state().tokens.find(k => k.id === ghoul.id).x;
  for (const c of [...players, screens[7]]) assert.equal(c.state().tokens.find(k => k.id === ghoul.id).x, finalX, c.name + " agrees with the DM");
  // each screen saw the moves in the order the server took them: never back to an earlier position after a later one
  const order = dm.messages.filter(m => m.type === "state").map(m => m.state.tokens.find(k => k.id === ghoul.id)?.x).filter(x => xs.includes(x));
  for (const c of players) {
    const seen = c.messages.filter(m => m.type === "state").map(m => m.state.tokens.find(k => k.id === ghoul.id)?.x).filter(x => xs.includes(x));
    assert.deepEqual(seen, order, c.name + " was sent the same sequence as the DM");
  }
  baseline(t, "multiplayer-burst", { moves: xs.length, screens: screens.length, settledMs: Math.round(settled) });
});
