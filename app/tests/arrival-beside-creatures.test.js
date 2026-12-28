// Run from repository root: node --test app/tests/arrival-beside-creatures.test.js
// A hero who is sent into a room where creatures stand already gets a square of their own. The creature under the hero's token could
// neither be seen nor taken hold of, also one that is still hidden: the DM had placed it there.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { OTHER, fixture, sheet } = require("./darkness-kit");

test("heroes sent into a room take no square a creature stands on, shown or hidden; things and the fallen are no hindrance", async t => {
  const f = await fixture(t, { configuration: null });
  await f.dm({ type: "autoFight", on: false });
  const dm = await f.screen("dm", "Test DM"), at = name => dm.state().tokens.find(k => k.name === name), spot = k => [k.map, k.x, k.y].join();
  const arrive = async id => { await f.dm({ type: "room", id, url: OTHER }); await f.sync(dm); };
  // where a hero arrives when nobody is there
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", {}) });
  await arrive("hero-00a");
  const middle = at("Hero A"); assert.equal(middle.map, OTHER);
  await f.dm({ type: "move", id: middle.id, x: 0.05, y: 0.05 });
  await f.dm({ type: "add", map: OTHER, url: "", name: "Grumble", kind: "monster", x: middle.x, y: middle.y, hpMax: 40, hidden: true }); await f.sync(dm);
  assert.equal(at("Grumble").hidden, true); assert.equal(spot(at("Grumble")), spot(middle));
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B", {}) });
  await arrive("hero-00b");
  assert.equal(at("Hero B").map, OTHER);
  assert.notEqual(spot(at("Hero B")), spot(at("Grumble")), "a hidden creature stands there");
  // fallen: the square is free again
  await f.dm({ type: "move", id: at("Hero B").id, x: 0.95, y: 0.95 });
  await f.dm({ type: "update", id: at("Grumble").id, hp: 0 }); await f.sync(dm);
  await f.dm({ type: "sheet", owner: "Player Three", sheet: sheet("hero-00c", "Hero C", {}) });
  await arrive("hero-00c");
  assert.equal(spot(at("Hero C")), spot(middle));
});
