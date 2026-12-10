// Run from repository root: node --test app/tests/token-conditions.test.js
// Conditions on a token (the token card's chips) and the token's size, on a running server: what is kept, who may change them,
// and that they are saved with the game. The server keeps only the SRD condition names (and concentrating and bloodied), each
// once, and one level of exhaustion at a time, as the 2014 rules have it. The DM changes any token; a player a player token only.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fetchTimed: fetch } = require("./server-test-kit.js");
const { HALL, fixture } = require("./darkness-kit.js");

// an action sent from a screen's own connection, as the page sends it
const post = async (f, a, screen) => {
  const r = await fetch(f.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": screen.id }, body: JSON.stringify(a) });
  return [r.status, await r.text()];
};
// a room with a hero of each player and a monster, with vision off, so every screen is sent every token
async function table(t) {
  const f = await fixture(t, { configuration: null });
  await f.dm({ type: "add", name: "Ghoul", kind: "monster", map: HALL, x: 0.5, y: 0.2, hpMax: 22, url: "" });
  await f.sync(f.watcher);
  return f;
}

test("the DM's conditions on a token: SRD names only, each once, and one level of exhaustion", async t => {
  const f = await table(t);
  const ghoul = () => f.token("Ghoul");
  await f.dm({ type: "update", id: ghoul().id, conds: ["prone", "poisoned", "prone", "on fire", "Prone", 7, null, "bloodied", "concentrating"] });
  await f.sync(f.watcher);
  assert.deepEqual(ghoul().conds, ["prone", "poisoned", "bloodied", "concentrating"]);
  // the chips add a level of exhaustion at the end of the list: that level replaces the one before, up or down
  await f.dm({ type: "update", id: ghoul().id, conds: [...ghoul().conds, "exhaustion 2"] });
  await f.sync(f.watcher);
  assert.deepEqual(ghoul().conds, ["prone", "poisoned", "bloodied", "concentrating", "exhaustion 2"]);
  await f.dm({ type: "update", id: ghoul().id, conds: [...ghoul().conds, "exhaustion 5"] });
  await f.sync(f.watcher);
  assert.deepEqual(ghoul().conds, ["prone", "poisoned", "bloodied", "concentrating", "exhaustion 5"]);
  await f.dm({ type: "update", id: ghoul().id, conds: ["exhaustion 1", "exhaustion 6", "stunned", "exhaustion 3"] });
  await f.sync(f.watcher);
  assert.deepEqual(ghoul().conds, ["stunned", "exhaustion 3"]);
  // anything but a list changes nothing; an empty list clears them
  await f.dm({ type: "update", id: ghoul().id, conds: "prone" });
  await f.sync(f.watcher);
  assert.deepEqual(ghoul().conds, ["stunned", "exhaustion 3"]);
  await f.dm({ type: "update", id: ghoul().id, conds: [] });
  await f.sync(f.watcher);
  assert.deepEqual(ghoul().conds, []);
});

test("a player changes the conditions and size of a player token only; a monster's stay the DM's", async t => {
  const f = await table(t);
  const { one, two } = await f.players();
  const ghoul = () => f.token("Ghoul"), hero = () => f.token("Hero A");
  await f.dm({ type: "update", id: ghoul().id, conds: ["frightened"], size: 2 });
  await f.sync(f.watcher);
  assert.deepEqual([ghoul().conds, ghoul().size], [["frightened"], 2]);
  // a player's change to a monster is not taken, and nothing is said about it
  assert.deepEqual(await post(f, { type: "update", id: ghoul().id, conds: ["prone"], size: 1, hidden: true, hp: 0 }, one), [204, ""]);
  await f.sync(f.watcher, one);
  assert.deepEqual([ghoul().conds, ghoul().size, ghoul().hidden, ghoul().hp], [["frightened"], 2, false, 22]);
  // a player token: conditions and size are the players' to change, as the token card and menu offer
  assert.deepEqual(await post(f, { type: "update", id: hero().id, conds: ["prone", "exhaustion 1"], size: 2 }, one), [204, ""]);
  await f.sync(f.watcher, one, two);
  assert.deepEqual([hero().conds, hero().size], [["prone", "exhaustion 1"], 2]);
  assert.deepEqual(two.state().tokens.find(k => k.id === hero().id).conds, ["prone", "exhaustion 1"], "every screen is sent the change");
  // size stays inside what a token may be, and the DM still changes either
  await post(f, { type: "update", id: hero().id, size: 40 }, one);
  await f.dm({ type: "update", id: ghoul().id, size: 3, conds: [] });
  await f.sync(f.watcher);
  assert.deepEqual([hero().size, ghoul().size, ghoul().conds], [6, 3, []]);
});

test("conditions are saved with the game, come back after a restart, and a new night clears them", async t => {
  const f = await table(t);
  await f.dm({ type: "update", id: f.token("Ghoul").id, conds: ["restrained"] });
  await f.dm({ type: "update", id: f.token("Hero A").id, conds: ["poisoned", "exhaustion 2"] });
  await f.sync(f.watcher);
  const saved = await f.saved();
  assert.deepEqual(saved.tokens.find(k => k.name === "Hero A").conds, ["poisoned", "exhaustion 2"]);
  await f.restart();
  assert.deepEqual([f.token("Ghoul").conds, f.token("Hero A").conds], [["restrained"], ["poisoned", "exhaustion 2"]]);
  // a campaign reset: the heroes stay, without their conditions; the monster goes with the other monsters
  await f.dm({ type: "campaignReset" });
  await f.sync(f.watcher);
  assert.deepEqual([f.token("Ghoul"), f.token("Hero A").conds], [undefined, []]);
});
