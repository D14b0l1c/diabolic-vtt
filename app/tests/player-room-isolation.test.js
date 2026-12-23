// Run from repository root: node --test app/tests/player-room-isolation.test.js
// A player's screen is sent only the rooms its player's heroes are in, whatever the vision setting: a split party with
// vision switched off everywhere, two groups in two rooms. The screen draws only its own hero's room, but what it is not
// to see must never reach it at all. The DM gets everything; a screen with no hero chosen (the table view, a spectator) is
// sent every revealed room as before (vision-runtime-server.test.js pins that).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { HALL, OTHER, fixture, sheet } = require("./darkness-kit.js");

async function split(t) {
  const f = await fixture(t, { configuration: null }); // no vision setup anywhere: vision is off in both rooms
  await f.dm({ type: "add", name: "Hall Ghoul", kind: "monster", map: HALL, x: 0.3, y: 0.3, hpMax: 22, url: "" });
  await f.dm({ type: "add", name: "Hall Shade", kind: "monster", map: HALL, x: 0.4, y: 0.3, hpMax: 22, url: "", hidden: true });
  await f.dm({ type: "add", name: "Wight", kind: "monster", map: OTHER, x: 0.5, y: 0.5, hpMax: 45, url: "" });
  await f.dm({ type: "add", name: "Lurker", kind: "monster", map: OTHER, x: 0.6, y: 0.5, hpMax: 45, url: "", hidden: true });
  await f.dm({ type: "room", id: "hero-00b", url: OTHER });
  await f.dm({ type: "initRoll", map: HALL });
  await f.dm({ type: "initRoll", map: OTHER });
  await f.sync(f.watcher);
  await f.move("Wight", f.token("Hero B").x + 0.05, f.token("Hero B").y); // beside its hero: in view
  const players = await f.players();
  const watcher = await f.screen("player", "Spectator"); // nobody's player: no hero at all
  await f.sync(f.watcher, players.one, players.two, players.table, watcher);
  return { f, ...players, watcher };
}
const names = (screen, map) => screen.state().tokens.filter(k => k.map === map).map(k => k.name).sort();
const id = (f, name) => f.watcher.state().tokens.find(k => k.name === name).id;

test("vision off, two groups in two rooms: each player is sent only its own hero's room, the revealed monsters there included", async t => {
  const { f, one, two } = await split(t);
  assert.equal(f.watcher.state().visionOn, undefined, "vision is on nowhere");
  // Player One plays Hero A in the hall: the hall, and nothing of the other room, not even its revealed Wight or Hero B
  assert.deepEqual(names(one, HALL), ["Hall Ghoul", "Hero A"]);
  assert.deepEqual(names(one, OTHER), [], "nothing of the other room");
  assert.deepEqual(Object.keys(one.state().init), [HALL], "only its own room's fight");
  // Player Two plays Hero B in the other room: the reverse
  assert.deepEqual(names(two, OTHER), ["Hero B", "Wight"]);
  assert.deepEqual(names(two, HALL), [], "nothing of the hall");
  assert.deepEqual(Object.keys(two.state().init), [OTHER]);
  // not in any form: the other room's token ids never reach the screen after the split
  const last = s => s.raw.slice(s.raw.lastIndexOf("\"type\":\"state\""));
  assert.ok(!last(one).includes(id(f, "Wight")) && !last(two).includes(id(f, "Hall Ghoul")));
  for (const s of [one, two]) for (const hidden of ["Hall Shade", "Lurker"]) assert.ok(!s.raw.includes(id(f, hidden)), s.name + " never gets a hidden monster");
  // the DM gets everything
  assert.deepEqual(names(f.watcher, HALL), ["Hall Ghoul", "Hall Shade", "Hero A"]);
  assert.deepEqual(names(f.watcher, OTHER), ["Hero B", "Lurker", "Wight"]);
});

test("a hero sent back to the hall is sent the hall again; a second hero under the same name adds no room", async t => {
  const { f, one, two } = await split(t);
  await f.dm({ type: "room", id: "hero-00b", url: HALL });
  await f.sync(one, two);
  assert.deepEqual(names(two, HALL), ["Hall Ghoul", "Hero A", "Hero B"], "back in the hall: the hall");
  assert.deepEqual(names(two, OTHER), [], "and nothing of the room it left");
  // a second hero under Player One's name, sent to the other room: the screen is the hero it chose, the typed name adds nothing
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00c", "Hero C") });
  await f.sync(f.watcher);
  await f.dm({ type: "room", id: "hero-00c", url: OTHER });
  await f.sync(one, two);
  assert.deepEqual(names(one, OTHER), []);
  assert.deepEqual(names(one, HALL), ["Hall Ghoul", "Hero A", "Hero B"]);
  assert.deepEqual(names(two, OTHER), [], "Player Two has no hero there");
});

test("a screen with no hero chosen, and a spectator, are sent every revealed room as before; never a hidden monster", async t => {
  const { f, table, watcher } = await split(t);
  for (const s of [table, watcher]) {
    assert.deepEqual(names(s, HALL), ["Hall Ghoul", "Hero A"], s.name);
    assert.deepEqual(names(s, OTHER), ["Hero B", "Wight"], s.name);
    for (const hidden of ["Hall Shade", "Lurker"]) assert.ok(!s.raw.includes(id(f, hidden)));
  }
});
