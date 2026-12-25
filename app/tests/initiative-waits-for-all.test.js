// Run from repository root: node --test app/tests/initiative-waits-for-all.test.js
// A fight that starts by itself waits for every hero on the map to roll initiative, also one who came in while the rolls were
// awaited: the order is built once, from all of them, so the highest roll has the first turn.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { HALL, OTHER, fixture, until } = require("./darkness-kit");

test("a hero who arrives while initiative is being rolled is waited for too, and the order is built from everybody's roll", async t => {
  const f = await fixture(t, { configuration: null });
  await f.dm({ type: "room", id: "hero-00b", url: OTHER }); // Hero B is not there yet
  const one = await f.screen("player", "Player One", "hero-00a"), two = await f.screen("player", "Player Two", "hero-00b");
  await f.dm({ type: "add", map: HALL, url: "", name: "Goblin", kind: "monster", x: 0.275, y: 0.525, hpMax: 30 });
  const init = () => f.watcher.state().init[HALL];
  await until("the fight is set up and waits for Hero A", () => init() && init().waiting && init().order.some(o => o.name === "Hero A" && o.pending));
  assert.equal(init().order.some(o => o.name === "Hero B"), false);
  await f.dm({ type: "room", id: "hero-00b", url: HALL }); // Hero B walks in while the roll is awaited
  await until("Hero B is asked to roll as well", () => init().order.some(o => o.name === "Hero B" && o.pending));
  await until("Hero B's screen is asked", () => (two.state().fightAsk || {}).roll);
  const begun = () => [...f.watcher.hello.state.chat, ...f.watcher.messages.filter(m => m.type === "chat").map(m => m.entry)].filter(e => e.text === "Everyone has rolled initiative. The fight begins!").length;
  // the first hero rolls: the fight does not begin without the second
  assert.deepEqual(await f.action({ type: "initMine", sheetId: "hero-00a", connection: one.id }, "Player One", "player"), [204, ""]);
  await f.sync(f.watcher);
  assert.equal(init().waiting, true, "still waiting for Hero B");
  assert.equal(begun(), 0);
  assert.deepEqual(await f.action({ type: "initMine", sheetId: "hero-00b", connection: two.id }, "Player Two", "player"), [204, ""]);
  await until("the fight begins", () => !init().waiting);
  await f.sync(f.watcher);
  assert.equal(begun(), 1, "told once, when everybody has rolled");
  const order = init().order;
  assert.deepEqual(order.map(o => o.name).sort(), ["Goblin", "Hero A", "Hero B"]);
  assert.ok(order.every(o => !o.pending && Number.isFinite(o.value)));
  assert.deepEqual(order.map(o => o.value), [...order.map(o => o.value)].sort((a, b) => b - a), "highest first");
  assert.deepEqual([init().round, init().turn], [1, 0], "the first turn of round 1 is the highest roll's");
});

test("a hero the DM takes out of the order while the rolls are awaited is not put back", async t => {
  const f = await fixture(t, { configuration: null });
  const one = await f.screen("player", "Player One", "hero-00a"), two = await f.screen("player", "Player Two", "hero-00b");
  await f.dm({ type: "add", map: HALL, url: "", name: "Goblin", kind: "monster", x: 0.275, y: 0.525, hpMax: 30 });
  const init = () => f.watcher.state().init[HALL];
  await until("the fight waits for both heroes", () => init() && init().waiting && ["Hero A", "Hero B"].every(n => init().order.some(o => o.name === n && o.pending)));
  const b = init().order.find(o => o.name === "Hero B");
  await f.dm({ type: "initRemove", map: HALL, id: b.id });
  await f.sync(f.watcher);
  assert.equal(init().order.some(o => o.name === "Hero B"), false, "taken out");
  assert.deepEqual(await f.action({ type: "initMine", sheetId: "hero-00a", connection: one.id }, "Player One", "player"), [204, ""]);
  await until("the fight begins without Hero B", () => !init().waiting);
  assert.equal(init().order.some(o => o.name === "Hero B"), false, "and not put back");
  assert.ok(two.id);
});
