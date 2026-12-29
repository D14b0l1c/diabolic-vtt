// Run from repository root: node --test app/tests/improvised-simulate.test.js
// How strong a ruling is, beside the hero's own attack (app/engine/improvised-simulate.js): counted exactly, and held against real dice.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../engine/improvised-actions.js"), S = require("../engine/improvised-simulate.js");
const near = (a, b, by = 1e-9) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`), read = a => { const r = R.readAction(a); assert.ok(r.action, r.errors.join(" ")); return r.action; };
const hero = { level: 5, prof: 3, mods: { str: 4, dex: 1, con: 2, int: 0, wis: 1, cha: 0 }, bonus: skill => (skill === "Athletics" ? 7 : 1), attack: { name: "Longsword", hit: 7, dice: "1d8+4", type: "slashing", count: 2 } };
const foe = { name: "Ogre", ac: 11, saves: { str: 4, dex: -1, con: 3, int: -3, wis: -2, cha: -2 }, skills: { Athletics: 4, Acrobatics: -1 }, takes: {} };

test("the hero's own attack: hits, critical hits and every attack of the action", () => {
  near(S.mean("2d6+3"), 10); near([...S.totals("2d6").values()].reduce((a, b) => a + b), 1); near(S.totals("2d6").get(7), 1 / 6);
  // +7 against armor class 11: a 4 or more hits, a 20 rolls the die twice
  near(S.ownAttack(hero, foe).each, .8 * 8.5 + .05 * 13); near(S.ownAttack(hero, foe).all, 2 * (.8 * 8.5 + .05 * 13));
  near(S.ownAttack(hero, { ...foe, takes: { slashing: .5 } }).each, (.8 * 8.5 + .05 * 13) / 2); assert.equal(S.ownAttack({ level: 1 }, foe), null);
});

test("a ruling is counted as it is played: checks, contests, saves, attacks, near misses, everyone near, the hero's own harm", () => {
  let seed = 7; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }, d = n => 1 + Math.floor(rnd() * n), sum = (n, s) => { let t = 0; while (n--) t += d(s); return t; };
  const often = (fn, n = 60000) => { let t = 0; for (let i = 0; i < n; i++) t += fn(); return t / n; };
  const check = read({ name: "Drop the shelf", kind: "check", skill: "Athletics", dc: 15, cost: "action", target: "creature", success: [{ do: "damage", dice: "2d6", type: "bludgeoning", to: "target" }, { do: "condition", cond: "prone" }], failure: [{ do: "damage", dice: "1d4", type: "bludgeoning", to: "self" }], partial: { within: 5, effects: [{ do: "damage", dice: "1d6", type: "bludgeoning", to: "target" }] }, repeat: "once" });
  const plain = S.oneTry(check, hero, foe); near(plain.works, .65); near(plain.half, 0); near(plain.harm, .65 * 7); near(plain.self, .35 * 2.5); assert.deepEqual(plain.sets, [{ name: "prone", chance: plain.works, length: "until it gets up" }]);
  const half = S.oneTry(check, hero, foe, { ...R.DEFAULTS, nearMiss: true }); near(half.half, .25); near(half.fails, .1);
  near(half.harm, often(() => { const r = d(20) + 7; return r >= 15 ? sum(2, 6) : r >= 10 ? d(6) : 0; }), .06);
  const contest = S.oneTry(read({ name: "Wrestle it down", kind: "contest", skill: "Athletics", vs: ["Athletics", "Acrobatics"], target: "creature", success: [{ do: "condition", cond: "restrained", rounds: 2 }] }), hero, foe);
  near(contest.works, often(() => (d(20) + 7 > d(20) + 4 ? 1 : 0)), .01); assert.equal(contest.sets[0].length, "for 2 rounds");
  const fire = S.oneTry(read({ name: "Tip the brazier", kind: "check", skill: "Athletics", dc: 12, target: "object", success: [{ do: "damage", dice: "2d6", type: "fire", to: "area", half: true }], area: 5, areaSave: "dex", areaDc: 13 }), hero, { ...foe, takes: { fire: 2 } });
  near(fire.harm, often(() => { if (d(20) + 7 < 12) return 0; const n = sum(2, 6); return 2 * (d(20) - 1 >= 13 ? Math.floor(n / 2) : n); }), .12);
  const thrown = S.oneTry(read({ name: "Throw the stool", kind: "attack", ability: "str", trained: true, target: "creature", success: [{ do: "damage", dice: "1d4", type: "bludgeoning", to: "target" }] }), hero, foe);
  near(thrown.harm, often(() => { const r = d(20); return r === 20 ? sum(2, 4) + 4 : r > 1 && r + 7 >= 11 ? d(4) + 4 : 0; }), .06);
});

test("the words a DM reads: beside the attack, with what a condition does told apart", () => {
  const weak = S.words(read({ name: "Kick sand", kind: "check", skill: "Athletics", dc: 15, target: "creature", success: [{ do: "condition", cond: "blinded", rounds: 1 }] }), hero, foe).join(" ");
  assert.match(weak, /It does no damage itself; the hero's own Longsword \(2 attacks\) does 14\.9\. Blinded for 1 round: 65 in 100\./);
  const strong = S.words(read({ name: "Drop the ceiling", kind: "check", skill: "Athletics", dc: 10, target: "creature", success: [{ do: "damage", dice: "10d10", type: "bludgeoning", to: "target" }], repeat: "repeat" }), hero, foe).join(" ");
  assert.match(strong, /Much stronger than an attack/); assert.match(strong, /Once per fight would be safer/);
  // what takes the place of one attack is held against one attack; a bonus action comes on top
  assert.match(S.words(read({ name: "Pommel", kind: "check", skill: "Athletics", dc: 10, cost: "attack", target: "creature", success: [{ do: "damage", dice: "1d8", type: "bludgeoning", to: "target" }] }), hero, foe).join(" "), /Longsword does 7\.5/);
  assert.match(S.words(read({ name: "Elbow", kind: "check", skill: "Athletics", dc: 10, cost: "bonus", target: "creature", success: [{ do: "damage", dice: "1d8", type: "bludgeoning", to: "target" }] }), hero, foe).join(" "), /on top of the attack/);
  assert.match(S.words(read({ name: "Elbow", kind: "check", skill: "Athletics", dc: 10, target: "creature", success: [{ do: "damage", dice: "1d8", type: "bludgeoning", to: "target" }] }), { level: 1, mods: {}, bonus: () => 0 }).join(" "), /a creature with armor class 14/);
});
