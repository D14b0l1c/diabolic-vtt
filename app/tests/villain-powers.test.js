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

test("the rest of what a type may give: a frenzy, a strike with a saving throw, a creature raised, false shapes, bad luck", () => {
  const d = VillainPowers.normalize({ version: 1, powers: {
    Wolf: { power: "Frenzy", frenzy: true, heal: [0, "H", "L"] }, Rider: { power: "Sad Strike", strike: { save: "cha", cond: "poisoned" } },
    Bones: { power: "Raise", summon: { monster: "Skeleton", uses: [1, 2, 3] } }, Trick: { power: "Copies", copies: [1, 2, 3] },
    Sparks: { power: "Bad Luck", luck: { die: [4, 4, 6], feet: [10, 15, 20] } },
    Wrong: { power: "Wrong", strike: { save: "cha", cond: "sleepy" }, summon: { monster: "", uses: 1 }, copies: 9, luck: { die: 5, feet: 10 } } } });
  assert.deepEqual(d.powers.Wrong, { power: "Wrong", form: "" });
  const kit = VillainPowers.build(d, ["Wolf", "Rider", "Bones", "Trick", "Sparks"], Scaling.umbraeth(6)); // tier 2, H 3
  assert.deepEqual(kit.frenzy, { name: "Frenzy", heal: 3 });
  assert.deepEqual(kit.strikes, [{ name: "Sad Strike", abil: "cha", dc: Scaling.umbraeth(6).dc, cond: "poisoned", rounds: 1, magic: true }]);
  assert.deepEqual(kit.summon, { name: "Raise", monster: "Skeleton", uses: 2 });
  assert.deepEqual([kit.copies, kit.luck, kit.unplayed], [2, { name: "Bad Luck", die: 4, feet: 15 }, []]);
  assert.deepEqual(VillainPowers.COPY, [0, 11, 8, 6]);
});

test("a lair's group is one fair fight: its health and attacks follow the heroes and are shared among the creatures", () => {
  // the worked table of the balance ruling of 2026-12-23
  assert.deepEqual([1, 2, 3, 4].map(n => Scaling.group(8, 4, n).hp), [192, 96, 64, 48]);
  assert.deepEqual([1, 2, 3, 4].map(n => Scaling.group(11, 4, n).hp), [240, 120, 80, 60]);
  const g = Scaling.group(8, 4, 3), h = Scaling.group(11, 4, 4);
  assert.deepEqual([g.ac, g.atk, g.dmg, g.area, g.dc, g.slots], [15, 5, "2d4+3", "2d4+2", 12, 4]);
  assert.deepEqual([h.ac, h.atk, h.dmg, h.area, h.dc], [15, 6, "2d4+5", "2d4+3", 13]);
  assert.equal(Scaling.group(1, 1, 4).dmg, "1d4+0");
  // a hero alone (ruling of 2026-12-23, lone hero): a tenth less health for each creature past the first, a strike one point lighter
  assert.deepEqual([1, 2, 3, 4].map(n => Scaling.group(8, 1, n).total), [48, 44, 39, 34]);
  assert.deepEqual([Scaling.group(8, 1, 2).dmg, Scaling.group(8, 2, 2).dmg, Scaling.group(3, 1, 1).dmg], ["2d4+2", "2d4+3", "1d4+0"]);
  assert.deepEqual([g.twist, g.trap], [12, 14], "what the lair's twist and its trap ask");
  assert.deepEqual(Scaling.unstruck(["a", "b", "c"], ["b"]), ["a", "c"], "one attack on each hero in a round");
  // four attacks among three, two or one standing; one attack among four takes turns
  assert.deepEqual([0, 1, 2].map(i => Scaling.share(4, 3, i, 0)), [2, 1, 1]);
  assert.deepEqual([0, 1, 2].map(i => Scaling.share(4, 3, i, 1)), [1, 1, 2]);
  assert.deepEqual([[0, 1].map(i => Scaling.share(4, 2, i, 5)), Scaling.share(4, 1, 0, 3)], [[2, 2], 4]);
  for (let round = 0; round < 4; round++) assert.equal([0, 1, 2, 3].reduce((n, i) => n + Scaling.share(1, 4, i, round), 0), 1);
});

test("the villain of the fair fight, and his Essences held to its limits", () => {
  const u = Scaling.villain(12, 4);
  assert.deepEqual([u.hp, u.ac, u.atk, u.claws, u.claw, u.dc, u.empowered, u.burst, u.regen, u.stand, u.budget], [144, 16, 8, 4, "2d4+4", 15, 6, "2d6", 6, 12, 36]);
  assert.deepEqual([Scaling.villain(12, 1).hp, Scaling.villain(12, 1).claws, Scaling.villain(12, 1).empowered], [36, 1, 2]);
  const d = VillainPowers.normalize(RAW), kit = VillainPowers.limit(VillainPowers.build(d, ["Fire", "Fangs", "Scythe", "Stone", "Gaze", "Mist"], u), u);
  assert.deepEqual(kit.riders.map(r => [r.name, r.flat, r.heal]), [["Burning", 6, 0], ["Long Fangs", 6, 6]]);
  assert.deepEqual(kit.moves.map(m => [m.name, m.dice, m.dc, m.once, m.area, m.rounds]), [["Burning", "2d6", 15, true, true, 1], ["Gaze", "", 15, false, false, 1], ["Cloak of Mist", "", 15, false, false, 1]]);
  assert.deepEqual([kit.total, kit.healCap, kit.regen, kit.stand, kit.ranged.expr, kit.ranged.bonus], [true, 36, 6, 12, "2d4+4", 8]);
});
