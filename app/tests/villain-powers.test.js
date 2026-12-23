// Run from repository root: node --test app/tests/villain-powers.test.js
// What the Essences that summoned a villain give him in a fight the table runs (engine/villain-powers.js).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const VillainPowers = require("../engine/villain-powers.js");
const Scaling = require("../client/scaling.js");

const RAW = { version: 1, shape: "{name} rises:", powers: {
  Mist: { power: "Cloak of Mist", form: "a cloak of mist", move: { save: "wis", cond: "frightened", feet: [10, 20, 30], area: true } },
  Fire: { power: "Burning", form: "veins of fire", rider: { dice: "Hd6", type: "fire" }, move: { save: "dex", dice: "2Hd8", type: "fire", half: true, feet: 20, area: true, once: true } },
  Fangs: { power: "Long Fangs", rider: { dice: ["Hd6", "Hd8", "Hd10"], type: "necrotic" }, heal: [0, "H", "L"] },
  Scythe: { power: "Scythe", reach: 5, ranged: { name: "Bolt", dice: "Hd10", type: "force", feet: 60 } },
  Stone: { power: "Stone Skin", regen: ["L", "2L", "3L"], returns: [1, 2, 3] },
  Gaze: { power: "Gaze", move: { save: "wis", cond: "frightened", feet: 60, targets: [1, 1, 2] } },
  Words: { power: "Only told", form: "a painted mask" },
  Bad: { power: "Bad", move: { save: "luck", feet: 10 }, rider: { dice: "many" }, regen: "lots", reach: -5 } } };

test("the file is made safe: what cannot be read is left out, a type with nothing to play keeps its name and shape", () => {
  const d = VillainPowers.normalize(RAW);
  assert.deepEqual(d.powers.Bad, { power: "Bad", form: "" });
  assert.deepEqual(d.powers.Words, { power: "Only told", form: "a painted mask" });
  assert.deepEqual(d.powers.Mist.move.feet, [10, 20, 30]);
  assert.deepEqual(d.powers.Fire.move.feet, [20, 20, 20]);
  assert.throws(() => VillainPowers.normalize({ version: 2 }), /version/);
  assert.equal(Object.keys(VillainPowers.normalize({ version: 1 }).powers).length, 0);
});

test("the summoning types make the villain: moves, riders, reach, an attack from afar, health back, by his tier", () => {
  const d = VillainPowers.normalize(RAW);
  const low = VillainPowers.build(d, ["Mist", "Fangs", "Stone", "Unknown"], Scaling.umbraeth(4));   // tier 1, H 2
  assert.deepEqual(low.powers, ["Cloak of Mist", "Long Fangs", "Stone Skin"]);
  assert.deepEqual(low.moves.map(m => [m.name, m.abil, m.cond, m.range, m.dc]), [["Cloak of Mist", "wis", "frightened", 10, Scaling.umbraeth(4).dc]]);
  assert.deepEqual(low.riders, [{ name: "Long Fangs", dice: "2d6", type: "necrotic", heal: 0 }]);
  assert.deepEqual([low.regen, low.returns, low.healCap, low.reach, low.ranged], [4, 1, 4, 0, null]);
  const high = VillainPowers.build(d, ["Fire", "Fangs", "Scythe", "Stone", "Gaze", "Fire"], Scaling.umbraeth(12)); // tier 3, H 6; a type twice counts once
  assert.deepEqual(high.riders, [{ name: "Burning", dice: "6d6", type: "fire", heal: 0 }, { name: "Long Fangs", dice: "6d10", type: "necrotic", heal: 12 }]);
  assert.deepEqual(high.moves.map(m => [m.name, m.dice, m.half, m.once, m.area, m.targets]), [["Burning", "12d8", true, true, true, undefined], ["Gaze", "", false, false, true, 2]]);
  assert.deepEqual([high.regen, high.returns, high.healCap, high.reach], [36, 3, 36, 5]);
  assert.deepEqual(high.ranged, { name: "Bolt", kind: "ranged", range: 60, bonus: Scaling.umbraeth(12).atk, expr: "6d10", type: "force" });
  assert.deepEqual(VillainPowers.build(d, ["Words"], Scaling.umbraeth(6)).unplayed, ["Only told"]);
});

test("his shape is told without numbers, and his moves take turns", () => {
  const d = VillainPowers.normalize(RAW), kit = VillainPowers.build(d, ["Mist", "Fire", "Words", "Fangs"], Scaling.umbraeth(8));
  assert.equal(VillainPowers.shape(d, kit, "The Master"), "The Master rises: a cloak of mist; veins of fire; a painted mask.");
  assert.equal(VillainPowers.shape(d, VillainPowers.build(d, ["Fangs"], Scaling.umbraeth(8)), "The Master"), "");
  assert.deepEqual(VillainPowers.rotate(["a", "b", "c"], 1), ["b", "c", "a"]);
  assert.deepEqual(VillainPowers.rotate(["a", "b", "c"], 5), ["c", "a", "b"]);
  assert.deepEqual(VillainPowers.rotate([], 3), []);
});
