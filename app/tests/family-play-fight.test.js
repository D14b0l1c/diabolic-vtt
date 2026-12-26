// Run from repository root: node --test app/tests/family-play-fight.test.js
// What a first family game asked of fights and of the party. This part needs no server: the dice of a room's creatures.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Encounters = require("../engine/encounters.js");

const dice = n => 1 + Math.floor(Math.random() * n);

test("a room with several creatures: each kind gets one before the rest is shared out", () => {
  assert.deepEqual(Encounters.mix(4, [3, 1, 1]), [2, 1, 1], "the last one listed is no longer left out by a low roll");
  assert.deepEqual(Encounters.mix(3, [4, 1, 1]), [1, 1, 1]);
  assert.deepEqual(Encounters.mix(6, [4, 1, 2]), [4, 1, 1]);
  for (let i = 0; i < 500; i++) {
    const kinds = 2 + (i % 3), total = kinds + dice(8) - 1, claims = Array.from({ length: kinds }, () => dice(4));
    const out = Encounters.mix(total, claims, dice);
    assert.equal(out.reduce((a, b) => a + b, 0), total, "the mix still sums to the total");
    assert.ok(out.every(n => n >= 1), `every kind is there (${total} of ${claims}: ${out})`);
  }
});

test("fewer creatures than kinds: the highest rolls come, and the dice break a tie, so no kind is always left out", () => {
  assert.deepEqual(Encounters.mix(2, [1, 3, 2]), [0, 1, 1]);
  const came = [0, 0, 0];
  for (let i = 0; i < 600; i++) {
    const out = Encounters.mix(2, [2, 2, 2], dice);
    assert.equal(out.reduce((a, b) => a + b, 0), 2);
    assert.ok(out.every(n => n <= 1), "never two of one kind while another is left out");
    out.forEach((n, k) => { came[k] += n; });
  }
  assert.ok(came.every(n => n > 100), `each kind comes in its turn (${came})`);
});

test("a whole room rolled for four heroes: every kind that shares the room is among the creatures", () => {
  const table = (name, creature, number) => ({ name, creature, token: "/t.png", number, dice: { encounter: 20, count: 4, behaviour: 6 },
    outcomes: [{ from: 1, to: 20, kind: "none" }], behaviours: [{ text: "Waiting", group: "guarding" }], maps: { hall: { once: true } } });
  const data = Encounters.normalize({ version: 1, level: "campaign", tables: [table("Singers", "Singer", "1d4"), table("Ghosts", "Ghost", "1d3"), table("Birds", "Bird", "1d3")] }, name => "/" + name, assert.fail);
  const tables = Encounters.tablesFor(data, "/hall");
  for (let i = 0; i < 300; i++) {
    const parts = Encounters.generateAll(tables, "/hall", { heroes: 4, grid: [20, 20] }, dice);
    assert.deepEqual(parts.map(p => p.table.creature), ["Singer", "Ghost", "Bird"], "four heroes meet at least four, so all three kinds come");
    assert.ok(parts.every(p => p.rolled.squares.length === p.rolled.count), "each has its squares");
  }
});
