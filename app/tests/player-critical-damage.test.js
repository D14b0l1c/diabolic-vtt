// Run from repository root: node --test app/tests/player-critical-damage.test.js
// A hero's critical hit, on a running server with seeded dice (2014 rules): after an attack roll with a natural 20, the next
// damage roll of that same attack rolls its damage dice twice and adds the modifier once (Battleaxe 1d8+3 becomes 2d8+3).
// The critical is used by one damage roll only, and an attack roll that is not a natural 20 clears it. The player can also
// mark a damage roll as a critical by hand (crit: true), for a critical from something other than a natural 20.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture, until } = require("./darkness-kit.js");
const { diceEnv } = require("./seeded-dice.js");

const entries = c => [...c.hello.state.chat, ...c.messages.filter(m => m.type === "chat").map(m => m.entry)].filter(e => e.roll);
const diceCount = expr => [...expr.matchAll(/(\d*)d\d+/g)].reduce((n, m) => n + Number(m[1] || 1), 0);

test("a hero's natural 20 doubles the damage dice of that attack's next damage roll, once, and not the modifier", async t => {
  const f = await fixture(t, { configuration: null, env: diceEnv(7) });
  const { one } = await f.players();
  const roll = async a => {
    const before = entries(one).length;
    const [status, text] = await f.action({ type: "roll", ...a }, "Player One", "player");
    assert.equal(status, 204, text);
    return until("the roll is told", () => entries(one).length > before && entries(one).at(-1));
  };
  // attack until a natural 20; every damage roll after an attack that is not a natural 20 is an ordinary one
  let hits = 0, natural20 = null;
  for (let i = 0; i < 200 && !natural20; i++) {
    const attack = await roll({ expr: "1d20+5", label: "Hero A: Battleaxe to hit" });
    if (attack.roll.nat === 20) { natural20 = attack; break; }
    if (hits++ < 3) {
      const damage = await roll({ expr: "1d8+3", label: "Hero A: Battleaxe damage" });
      assert.equal(damage.roll.expr, "1d8+3");
      assert.equal(damage.roll.dice.length, 1);
      assert.doesNotMatch(damage.label, /critical/i);
    }
  }
  assert.ok(natural20, "the seeded dice give a natural 20");

  const critical = await roll({ expr: "1d8+3", label: "Hero A: Battleaxe damage" });
  assert.equal(critical.roll.expr, "2d8+3", "the dice are doubled, the modifier is not");
  assert.equal(critical.roll.dice.length, 2);
  assert.equal(critical.roll.total, critical.roll.dice[0] + critical.roll.dice[1] + 3);
  assert.match(critical.label, /critical hit/i);

  // used once
  const after = await roll({ expr: "1d8+3", label: "Hero A: Battleaxe damage" });
  assert.equal(after.roll.expr, "1d8+3");
  assert.doesNotMatch(after.label, /critical/i);
});

test("a natural 20 belongs to its own attack: another attack's damage, or a later attack that is not a 20, is ordinary", async t => {
  const f = await fixture(t, { configuration: null, env: diceEnv(7) });
  const { one } = await f.players();
  const roll = async a => {
    const before = entries(one).length;
    const [status, text] = await f.action({ type: "roll", ...a }, "Player One", "player");
    assert.equal(status, 204, text);
    return until("the roll is told", () => entries(one).length > before && entries(one).at(-1));
  };
  let found = false;
  for (let i = 0; i < 200 && !found; i++) found = (await roll({ expr: "1d20+5", label: "Hero A: Battleaxe to hit" })).roll.nat === 20;
  assert.ok(found, "the seeded dice give a natural 20");
  const other = await roll({ expr: "1d6+3", label: "Hero A: Handaxe damage" });
  assert.equal(other.roll.expr, "1d6+3", "another attack's damage is not a critical");
  // a new attack roll of the same attack that is not a natural 20 clears the critical
  let cleared = false;
  for (let i = 0; i < 50 && !cleared; i++) cleared = (await roll({ expr: "1d20+5", label: "Hero A: Battleaxe to hit" })).roll.nat !== 20;
  assert.ok(cleared);
  const damage = await roll({ expr: "1d8+3", label: "Hero A: Battleaxe damage" });
  assert.equal(damage.roll.expr, "1d8+3");
});

test("a damage roll marked critical by hand doubles every die and no modifier", async t => {
  const f = await fixture(t, { configuration: null, env: diceEnv(3) });
  const { one } = await f.players();
  const before = entries(one).length;
  const [status, text] = await f.action({ type: "roll", expr: "2d6+1d4+2", label: "Hero A: Greatsword damage", crit: true }, "Player One", "player");
  assert.equal(status, 204, text);
  const entry = await until("the roll is told", () => entries(one).length > before && entries(one).at(-1));
  assert.equal(entry.roll.expr, "4d6+2d4+2");
  assert.equal(diceCount(entry.roll.expr), 6);
  assert.equal(entry.roll.total, entry.roll.dice.reduce((n, v) => n + v, 0) + 2);
  assert.match(entry.label, /critical hit/i);
  // crit on an attack roll changes nothing: only damage dice are doubled
  const [s2] = await f.action({ type: "roll", expr: "1d20+5", label: "Hero A: Greatsword to hit", crit: true }, "Player One", "player");
  assert.equal(s2, 204);
  const attack = await until("the attack is told", () => entries(one).at(-1).label === "Hero A: Greatsword to hit" && entries(one).at(-1));
  assert.equal(attack.roll.expr, "1d20+5");
});
