// Run from repository root: node --test app/tests/table-screen-follows.test.js
// A screen that only watches (the TV: a player's screen with no hero). While a DM is connected it is on the DM's map. With no
// DM it goes where the heroes are: to a room with a fight, else to the one with the most of them, and it does not jump about.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { HALL, OTHER, fixture, sheet, envelope, seg, until } = require("./darkness-kit");
const { closeDM } = require("./server-test-kit");

const THIRD = "/content/Lairs/images/02%20Third%20map.png";
const monster = { kind: "monster", name: "Wolf", url: "", hp: 9, hpMax: 9, ac: 10, x: 0.4, y: 0.4 };

// Heroes A, B and C, each played at a screen of its own, hero D whom nobody plays, and a TV.
async function table(t, options) {
  const f = await fixture(t, { configuration: null, ...options });
  fs.copyFileSync(path.join(f.data, "../content/Lairs/images/01 Other map.png"), path.join(f.data, "../content/Lairs/images/02 Third map.png"));
  for (const [id, who, name] of [["hero-00c", "Player Three", "Hero C"], ["hero-00d", "Nobody Here", "Hero D"]]) await f.dm({ type: "sheet", owner: who, sheet: sheet(id, name) });
  f.a = await f.screen("player", "Player One", "hero-00a"); f.b = await f.screen("player", "Player Two", "hero-00b"); f.c = await f.screen("player", "Player Three", "hero-00c");
  f.tv = await f.screen("player", "TV");
  await f.sync(f.tv, f.a);
  f.tokenA = f.token("Hero A").id;
  f.go = async (id, url) => { await f.dm({ type: "room", id: "hero-00" + id, url }); await f.sync(f.tv); };
  // every DM's screen closes; then a player steps, so that every screen is sent the game again
  f.alone = async () => { f.watcher.res.destroy(); closeDM(f.base); await until("no DM is connected", () => !f.tv.messages.filter(m => m.type === "presence").at(-1).users.some(u => u.dm)); await f.step(); };
  let steps = 0;
  f.step = async () => {
    const x = 0.2 + 0.01 * (++steps % 5), n = f.tv.messages.length;
    const [status, text] = await f.action({ type: "move", id: f.tokenA, x, y: 0.5, connection: f.a.id }, "Player One", "player");
    assert.ok(status < 300, text);
    await until("the TV is sent the game", () => f.tv.messages.slice(n).some(m => m.type === "state"));
  };
  f.shows = () => f.tv.state().map;
  return f;
}

test("with a DM connected the TV is on the DM's map, and with none it goes with the heroes who are played", async t => {
  const f = await table(t);
  assert.equal(f.shows(), HALL);
  for (const id of ["a", "b", "c"]) await f.go(id, OTHER);
  assert.equal(f.shows(), HALL, "the DM's screen is connected: nothing is changed for the TV");
  await f.alone();
  assert.equal(f.shows(), OTHER, "the hero nobody plays does not keep it in the first room");
  assert.equal(f.a.state().map, HALL, "a screen with a hero is told what it always was");
  const late = await f.screen("player", "Another TV");
  assert.equal(late.state().map, OTHER, "a TV that joins now is brought there at once");

  // a DM comes back: the TV stays until the DM moves the party, also when the party goes back to the room the DM had before
  await f.go("a", THIRD);
  assert.equal(f.shows(), OTHER);
  await f.dm({ type: "map", url: HALL }); await f.sync(f.tv);
  assert.equal(f.shows(), HALL);
});

test("a split party: the most heroes, a tie changes nothing, and a fight comes first until it is over", async t => {
  const f = await table(t);
  await f.go("b", OTHER); await f.go("c", OTHER);
  await f.alone();
  assert.equal(f.shows(), OTHER, "two of three are there");
  // one against one against one: it stays
  await f.go("c", THIRD); await f.alone();
  assert.equal(f.shows(), OTHER);
  // a fight in the hall, with one hero in it, goes before a room with two
  await f.go("c", OTHER);
  await f.dm({ type: "add", map: HALL, ...monster }); await f.sync(f.watcher = await f.screen("dm", "Test DM"));
  await f.dm({ type: "initAdd", map: HALL, tokenId: f.token("Wolf").id });
  await f.alone();
  assert.equal(f.shows(), HALL);
  // a second fight with more heroes in it does not take the TV away from the first
  await f.dm({ type: "add", map: OTHER, ...monster, name: "Bear" }); await f.sync(f.watcher = await f.screen("dm", "Test DM"));
  await f.dm({ type: "initAdd", map: OTHER, tokenId: f.token("Bear").id });
  await f.alone();
  assert.equal(f.shows(), HALL);
  await f.dm({ type: "initEnd", map: HALL });
  await f.alone();
  assert.equal(f.shows(), OTHER);
});

test("what the TV is sent belongs to the room it shows", async t => {
  const f = await table(t);
  for (const id of ["a", "b", "c"]) await f.go(id, OTHER);
  await f.dm({ type: "grid", url: OTHER, cols: 20 });
  await f.config({ type: "save", url: OTHER, configuration: envelope(OTHER, { walls: [seg(0.9, 0, 0.9, 1)] }) });
  await f.config({ type: "toggle", url: OTHER, enabled: true });
  await f.sync(f.tv);
  assert.ok(!f.tv.state().sight, "the hall has no vision");
  await f.alone();
  assert.equal(f.shows(), OTHER);
  assert.ok(f.tv.state().sight, "it is sent what the heroes see in the room it shows");
  assert.ok(f.tv.state().tokens.some(k => k.name === "Hero A" && k.map === OTHER));
});
