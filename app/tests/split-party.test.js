// Run from repository root: node --test app/tests/split-party.test.js
// A split party on a running server: two heroes in two rooms, a fight in each at the same time. Each fight keeps its own
// order, turn and round; each player is sent what their own hero can see; the DM sees both; leaving a room leaves its fight,
// and the whole party moved back is one room and one fight again. Everything is saved and survives a restart.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fetchTimed: fetch } = require("./server-test-kit.js");
const { HALL, OTHER, fixture } = require("./darkness-kit.js");

const post = async (f, a, screen) => {
  const r = await fetch(f.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": screen.id }, body: JSON.stringify(a) });
  return [r.status, await r.text()];
};
const names = (state, map) => ((state.init || {})[map] || { order: [] }).order.map(o => o.name).sort();
const at = (state, map) => { const it = state.init[map]; return [it.round, it.order[it.turn].name]; };

// The hall has vision on (a wall with a closed door down the middle); the other room has none. Hero A stays in the hall with
// a ghoul; Hero B is sent to the other room, where a wight waits.
async function split(t) {
  const f = await fixture(t);
  await f.dm({ type: "add", name: "Ghoul", kind: "monster", map: HALL, x: 0.3, y: 0.3, hpMax: 22, url: "" });
  await f.dm({ type: "add", name: "Wight", kind: "monster", map: OTHER, x: 0.5, y: 0.5, hpMax: 45, url: "" });
  await f.dm({ type: "room", id: "hero-00b", url: OTHER });
  await f.sync(f.watcher);
  await f.move("Wight", f.token("Hero B").x + 0.05, f.token("Hero B").y); // beside its hero: in view
  const players = await f.players();
  return { f, ...players };
}

test("two rooms, two fights at once: each keeps its own order, turn and round", async t => {
  const { f, one, two } = await split(t);
  const dm = f.watcher;
  assert.equal(f.token("Hero B").map, OTHER);
  assert.equal(dm.state().sheets.find(s => s.id === "hero-00b").room, OTHER);
  await f.dm({ type: "initRoll", map: HALL });
  await f.dm({ type: "initRoll", map: OTHER });
  await f.sync(dm, one, two);
  assert.deepEqual(names(dm.state(), HALL), ["Ghoul", "Hero A"]);
  assert.deepEqual(names(dm.state(), OTHER), ["Hero B", "Wight"]);
  // Next in one room moves that fight only, round after round
  const otherBefore = at(dm.state(), OTHER);
  await f.dm({ type: "initNext", map: HALL });
  await f.dm({ type: "initNext", map: HALL });
  await f.sync(dm);
  assert.deepEqual(at(dm.state(), HALL)[0], 2);
  assert.deepEqual(at(dm.state(), OTHER), otherBefore);
  // a player's End my turn in the other room ends that hero's turn there, and nothing in the hall
  const hallBefore = at(dm.state(), HALL);
  if (at(dm.state(), OTHER)[1] !== "Hero B") await f.dm({ type: "initNext", map: OTHER });
  await f.sync(dm);
  assert.equal(at(dm.state(), OTHER)[1], "Hero B");
  assert.deepEqual(await post(f, { type: "initDone", map: OTHER, sheetId: "hero-00b" }, two), [204, ""]);
  await f.sync(dm);
  assert.equal(at(dm.state(), OTHER)[1], "Wight");
  assert.deepEqual(at(dm.state(), HALL), hallBefore);
  // ending the hall's fight leaves the other one going
  await f.dm({ type: "initEnd", map: HALL });
  await f.sync(dm);
  assert.equal(dm.state().init[HALL], undefined);
  assert.deepEqual(names(dm.state(), OTHER), ["Hero B", "Wight"]);
  // both fights are saved; the one still going is there after a restart, as it was
  const kept = at(dm.state(), OTHER);
  await f.restart();
  assert.deepEqual([f.watcher.state().init[HALL], at(f.watcher.state(), OTHER)], [undefined, kept]);
});

test("each player is sent what their own hero can see; the DM sees both rooms", async t => {
  const { f, one, two } = await split(t);
  await f.sync(f.watcher, one, two);
  const ids = c => c.state().tokens.map(k => k.name).sort();
  // the hall has vision: Hero A sees its own half (the ghoul), not across the closed door; Hero B, elsewhere, sees nothing there
  assert.ok(one.state().sight, "Hero A is sent its sight in the hall");
  assert.equal(two.state().sight, undefined, "the other room has no vision: no sight is sent");
  assert.ok(ids(one).includes("Ghoul") && ids(one).includes("Hero A"));
  assert.ok(!ids(two).includes("Ghoul"), "a hero in another room is not sent what is in the hall");
  // the other room has no vision: every shown token there is sent, as ever
  assert.ok(ids(two).includes("Wight") && ids(two).includes("Hero B"));
  assert.deepEqual(ids(f.watcher), ["Ghoul", "Hero A", "Hero B", "Wight"]);
  // the hall's fight: the player in the other room is not told who is in it
  await f.dm({ type: "initRoll", map: HALL });
  await f.sync(f.watcher, one, two);
  assert.ok(!two.raw.includes(f.token("Ghoul").id), "the ghoul's id never reaches the player in the other room");
});

test("leaving a room leaves its fight; the whole party moved back is one room again", async t => {
  const { f, one, two } = await split(t);
  const dm = f.watcher;
  await f.dm({ type: "initRoll", map: OTHER });
  await f.sync(dm);
  assert.deepEqual(names(dm.state(), OTHER), ["Hero B", "Wight"]);
  // the DM moves the whole party to the hall: Hero B leaves the other room's fight; the wight stays where it was
  await f.dm({ type: "map", url: HALL });
  await f.sync(dm, one, two);
  assert.deepEqual([f.token("Hero A").map, f.token("Hero B").map, f.token("Wight").map], [HALL, HALL, OTHER]);
  assert.deepEqual(names(dm.state(), OTHER), ["Wight"]);
  assert.ok(two.state().sight, "back in the hall, Hero B is sent its sight there");
  assert.ok(two.state().tokens.some(k => k.name === "Hero B"));
  // a fight in the hall now has both heroes in it
  await f.dm({ type: "initRoll", map: HALL });
  await f.sync(dm);
  assert.deepEqual(names(dm.state(), HALL), ["Ghoul", "Hero A", "Hero B"]);
});
