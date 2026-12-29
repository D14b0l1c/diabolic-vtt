// Run from repository root: node --test app/tests/family-play-pause.test.js
// The DM's Pause: every screen says so, no turn passes and no monster acts by itself, players wait; Resume goes on.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { HALL, fixture, sheet } = require("./darkness-kit");
const { actionHeaders, fetchTimed } = require("./server-test-kit");

const sleep = ms => new Promise(done => setTimeout(done, ms));
const until = async (what, check, ms = 30000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) { const v = check(); if (v) return v; }
  assert.fail("timed out waiting for " + what);
};

test("a paused game: every screen says so, the turn does not pass, nobody moves, and Resume goes on", async t => {
  const f = await fixture(t, { configuration: null, env: { AUTO_STEP_MS: "150", AUTO_TURN_MS: "600000", AUTO_DM_IDLE_MS: "3000", AUTO_AWAY_MS: "600000" } });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", { hp: 100, hpMax: 100 }) });
  await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.9, y: 0.5, hpMax: 40 });
  f.one = await f.screen("player", "Player One", "hero-00a");
  f.watcher = await f.screen("dm", "Test DM");
  f.tv = await f.screen("player", "Table");
  const all = () => f.sync(f.watcher, f.one, f.tv);
  const send = async (a) => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", f.one.name), body: JSON.stringify({ who: f.one.name, role: "player", connection: f.one.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  await f.dm({ type: "initAsk", map: HALL });
  await send({ type: "initMine", sheetId: "hero-00a" });
  await f.dm({ type: "initFill", map: HALL });
  await all();
  // the monster's turn (the one the table plays by itself), and the pause falls on it
  const up = () => { const it = f.watcher.state().init[HALL]; return f.watcher.state().tokens.find(k => k.id === it.order[it.turn].tokenId).name; };
  if (up() !== "Grumble") await f.dm({ type: "initNext", map: HALL });
  await f.dm({ type: "pause", on: true });
  await all();
  for (const screen of [f.one, f.watcher, f.tv]) assert.equal(screen.state().paused, true, screen.name);
  // on a busy machine the monster's turn may have been played before the pause got there: the DM goes on to it again
  if (up() !== "Grumble") { await f.dm({ type: "initNext", map: HALL }); await all(); }
  assert.equal(up(), "Grumble", "the pause holds the monster's turn");
  const turn = () => f.watcher.state().init[HALL].turn + ":" + f.watcher.state().init[HALL].round, before = turn();
  const own = f.watcher.state().tokens.find(k => k.sheetId === "hero-00a");
  assert.equal((await send({ type: "move", id: own.id, x: 0.3, y: 0.3 })).message, "The game is paused.");
  assert.equal((await send({ type: "initDone", map: HALL, sheetId: "hero-00a" })).message, "The game is paused.");
  await sleep(3000); // many times the pause before a monster acts
  await all();
  assert.equal(turn(), before, "the turn did not pass");
  const now = f.watcher.state().tokens.find(k => k.sheetId === "hero-00a");
  assert.deepEqual([now.x, now.y], [own.x, own.y]);
  // the DM still corrects and moves
  await f.dm({ type: "move", id: own.id, x: 0.3, y: 0.3 });
  await f.dm({ type: "pause", on: false });
  await all();
  assert.ok(!f.one.state().paused);
  await until("the turns go on", () => turn() !== before);
});

// The first screen that connects is told of the game before it counts as connected. A pause holds only beside a DM's screen, so
// the DM who came back after a restart was told of a running game, pressed Pause again, and nothing happened.
test("a paused game after a restart: the DM's own screen and the players' say so as soon as the DM is back, and one press goes on", async t => {
  const f = await fixture(t, { configuration: null, env: { AUTO_DM_IDLE_MS: "600000" } });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", {}) });
  await f.dm({ type: "pause", on: true });
  await f.stop();
  await f.start();
  f.one = await f.screen("player", "Player One", "hero-00a");
  assert.ok(!f.one.hello.state.paused, "without a DM's screen nothing is held");
  const dm = await f.screen("dm", "Test DM");
  assert.equal(dm.hello.state.paused, true, "the DM's button has to say Resume");
  await until("the player is told", () => f.one.state().paused === true, 5000);
  dm.res.destroy();
  await until("the DM has gone, and the table is not held up", () => !f.one.state().paused, 5000);
  const back = await f.screen("dm", "Test DM");
  assert.equal(back.hello.state.paused, true);
  await f.dm({ type: "pause", on: !back.hello.state.paused });
  await until("it goes on", () => !f.one.state().paused && !back.state().paused, 5000);
});
