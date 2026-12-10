// Run from repository root: node --test app/tests/monster-attacks.test.js
// A monster's attack on a hero, on a running server with seeded dice: the DM rolls it (monsterCombatRoll) and then applies or
// discards the damage (monsterCombatResolve). The 2014 rules: a natural 20 always hits and is a critical hit (the damage dice
// are rolled twice), a natural 1 always misses, otherwise the attack hits when its total meets the Armor Class. Confirmed
// damage takes temporary hit points first; a hero at 0 hit points is left to the DM.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fetchTimed: fetch } = require("./server-test-kit.js");
const { HALL, fixture } = require("./darkness-kit.js");
const { diceEnv } = require("./seeded-dice.js");
const Scaling = require("../client/scaling.js");
const banshee = require("../monster-profiles/banshee.json");

const post = async (f, a, screen) => {
  const r = await fetch(f.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": screen.id }, body: JSON.stringify(a) });
  return [r.status, await r.text()];
};
const diceIn = expr => [...expr.matchAll(/(\d*)d\d+/g)].reduce((n, m) => n + Number(m[1] || 1), 0);

test("monster attacks: natural 20 and 1, Armor Class, critical dice, and damage applied once through temporary hit points", async t => {
  const f = await fixture(t, { configuration: null, env: diceEnv(2) });
  await f.dm({ type: "add", name: "Banshee", kind: "monster", map: HALL, x: 0.5, y: 0.2, hpMax: 45, url: "" });
  await f.sync(f.watcher);
  const stats = Scaling.build(banshee, 3); // the heroes are level 3
  const ghost = f.token("Banshee").id, rolls = () => f.watcher.state().monsterCombatRolls;
  // forty attacks on Hero B with the sheet's Armor Class (14), then twenty with a typed Armor Class of 6, which the
  // scaled bonus reaches with any die but a natural 1
  for (let i = 0; i < 40; i++) await f.dm({ type: "monsterCombatRoll", map: HALL, tokenId: ghost, sheetId: "hero-00b" });
  for (let i = 0; i < 20; i++) await f.dm({ type: "monsterCombatRoll", map: HALL, tokenId: ghost, sheetId: "hero-00b", ac: 6 });
  await f.sync(f.watcher);
  const all = rolls();
  assert.equal(all.length, 60);
  for (const [i, r] of all.entries()) {
    const nat = r.attack.nat, ac = i < 40 ? 14 : 6;
    assert.equal(r.attack.total, nat + stats.atk, "the attack bonus is the scaled one");
    assert.equal(r.ac, ac);
    assert.equal(r.hit, nat === 20 || (nat !== 1 && r.attack.total >= ac), "hit at " + nat + " against " + ac);
    assert.equal(r.critical, nat === 20);
    assert.equal(r.status, r.hit ? "pending" : "miss");
    if (!r.hit) { assert.equal(r.damage, null); continue; }
    assert.equal(r.damage.dice.length, diceIn(stats.dmg) * (r.critical ? 2 : 1), "a critical hit rolls the damage dice twice");
  }
  // the seed gives a natural 20, misses on the Armor Class, and a natural 1 against Armor Class 6, which is a miss
  assert.ok(all.some(r => r.critical), "a natural 20");
  assert.ok(all.slice(0, 40).some(r => !r.hit && r.attack.nat !== 1), "a miss on the Armor Class");
  assert.ok(all.slice(40).some(r => r.attack.nat === 1 && !r.hit), "a natural 1 misses although the total reaches the Armor Class");
  // a high typed Armor Class: only a natural 20 hits
  await f.dm({ type: "monsterCombatRoll", map: HALL, tokenId: ghost, sheetId: "hero-00b", ac: 30 });
  await f.sync(f.watcher);
  const high = rolls().at(-1);
  assert.equal(high.ac, 30);
  assert.equal(high.hit, high.attack.nat === 20);

  // applying the damage: temporary hit points first, once only
  const hits = all.filter(r => r.status === "pending");
  assert.ok(hits.length >= 4, "enough hits to apply, discard and refuse");
  await f.dm({ type: "sheetPatch", id: "hero-00b", patch: { temp: 3 } });
  await f.dm({ type: "monsterCombatResolve", id: hits[0].id, amount: 7 });
  await f.sync(f.watcher);
  const hero = () => f.watcher.state().sheets.find(s => s.id === "hero-00b");
  assert.deepEqual([hero().hp, hero().temp], [16, 0]);
  assert.deepEqual(rolls().find(r => r.id === hits[0].id).applied, { amount: 7, absorbed: 3, before: 20, after: 16 });
  assert.deepEqual(await f.action({ type: "monsterCombatResolve", id: hits[0].id, amount: 7 }), [400, "Attack already resolved or unavailable"], "the same attack is not applied twice");
  assert.equal(hero().hp, 16);
  // a miss has nothing to apply; a discarded hit changes nothing
  assert.deepEqual(await f.action({ type: "monsterCombatResolve", id: all.find(r => r.status === "miss").id, amount: 5 }), [400, "Attack already resolved or unavailable"]);
  await f.dm({ type: "monsterCombatResolve", id: hits[1].id, discard: true });
  await f.sync(f.watcher);
  assert.deepEqual([rolls().find(r => r.id === hits[1].id).status, hero().hp], ["discarded", 16]);
  // damage never takes a hero below 0, and a hero at 0 is the DM's to adjudicate
  await f.dm({ type: "monsterCombatResolve", id: hits[2].id, amount: 99 });
  await f.sync(f.watcher);
  assert.equal(hero().hp, 0);
  assert.deepEqual(await f.action({ type: "monsterCombatResolve", id: hits[3].id, amount: 1 }), [400, "Target at zero HP requires manual death adjudication"]);
  // a defeated monster does not attack
  await f.dm({ type: "update", id: ghost, hp: 0 });
  assert.deepEqual(await f.action({ type: "monsterCombatRoll", map: HALL, tokenId: ghost, sheetId: "hero-00a" }), [400, "Select active monster and hero in room"]);
});

test("only the DM rolls a monster's attack or applies it", async t => {
  const f = await fixture(t, { configuration: null });
  await f.dm({ type: "add", name: "Banshee", kind: "monster", map: HALL, x: 0.5, y: 0.2, hpMax: 45, url: "" });
  await f.sync(f.watcher);
  const { one } = await f.players();
  const ghost = f.token("Banshee").id;
  assert.equal((await post(f, { type: "monsterCombatRoll", map: HALL, tokenId: ghost, sheetId: "hero-00a" }, one))[0], 403);
  await f.dm({ type: "monsterCombatRoll", map: HALL, tokenId: ghost, sheetId: "hero-00a" });
  await f.sync(f.watcher);
  const r = f.watcher.state().monsterCombatRolls.at(-1);
  assert.equal((await post(f, { type: "monsterCombatResolve", id: r.id, amount: 3 }, one))[0], 403);
  await f.sync(f.watcher, one);
  assert.equal(f.watcher.state().sheets.find(s => s.id === "hero-00a").hp, 20);
  assert.equal("monsterCombatRolls" in one.state(), false, "players are not sent the DM's attack rolls");
});
