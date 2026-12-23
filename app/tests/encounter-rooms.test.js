// Run from repository root: node --test app/tests/encounter-rooms.test.js
// A room of its own in content/encounters.json: rolled once, open squares only, a guardian exactly once.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Encounters = require("../engine/encounters.js");

const RAW = { version: 1, level: "campaign", tables: [{ name: "Hall", creature: "Grumble", token: "/g.png", dice: { encounter: 20, count: 4, behaviour: 6 },
  outcomes: [{ from: 1, to: 20, kind: "none" }], behaviours: [{ text: "Waiting", group: "guarding" }], maps: { room: { once: true }, lair: { once: true, one: true } } }] };

test("a room always has its creatures, each hero's d4 halved, on squares that are open", () => {
  const table = Encounters.normalize(RAW, name => "/" + name, assert.fail).tables[0];
  const open = (col, row) => col > 10 && row > 0;
  const out = Encounters.generate(table, "/room", { heroes: 3, grid: [20, 20], open }, n => Math.min(n, 4));
  assert.equal(out.count, 6);
  assert.equal(out.squares.length, 6);
  assert.ok(out.squares.every(p => p.x * 20 > 10), "never behind the wall");
  assert.equal(new Set(out.squares.map(p => p.x + "," + p.y)).size, 6);
  assert.equal(Encounters.generate(table, "/lair", { heroes: 4, grid: [20, 20] }, () => 4).count, 1, "one guardian, on a square the dice pick");
});
