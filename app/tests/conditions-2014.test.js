// Run from repository root: node --test app/tests/conditions-2014.test.js
// The SRD 5.1 (2014) conditions as rules (engine/conditions-2014.js): what they do to attack rolls, ability checks, saving
// throws and speed, how advantage and disadvantage from several sources cancel, and the exhaustion ladder. Pure functions:
// nothing is stored, so a list without a condition is a creature without its effects.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../engine/conditions-2014.js");
const Combat = require("../engine/combat-movement.js");

const mode = (o) => C.d20(o).mode;

test("attack rolls: the attacker's conditions and the target's, each side named in the reason", () => {
  for (const c of ["blinded", "frightened", "poisoned", "prone", "restrained"]) {
    const r = C.d20({ kind: "attack", self: [c] });
    assert.equal(r.mode, "dis", c);
    assert.equal(r.why, "disadvantage: " + c);
  }
  assert.equal(C.d20({ kind: "attack", self: ["invisible"] }).why, "advantage: invisible");
  for (const c of ["blinded", "paralyzed", "petrified", "restrained", "stunned", "unconscious"])
    assert.deepEqual([mode({ kind: "attack", target: [c] }), C.d20({ kind: "attack", target: [c] }).advantage], ["adv", ["target " + c]], c);
  assert.equal(C.d20({ kind: "attack", target: ["invisible"] }).why, "disadvantage: target invisible");
  // prone: advantage from within 5 feet, disadvantage from farther away, a plain note when the distance is not known
  assert.equal(mode({ kind: "attack", target: ["prone"], near: true }), "adv");
  assert.equal(mode({ kind: "attack", target: ["prone"], near: false }), "dis");
  const unknown = C.d20({ kind: "attack", target: ["prone"] });
  assert.equal(unknown.mode, null);
  assert.match(unknown.why, /distance not known/);
  // conditions that change no attack roll
  for (const c of ["charmed", "deafened", "grappled", "concentrating", "bloodied", "exhaustion 2"]) assert.equal(C.d20({ kind: "attack", self: [c], target: [c] }).why, "", c);
});

test("advantage and disadvantage from several sources cancel to a straight roll, whatever the count", () => {
  const r = C.d20({ kind: "attack", self: ["poisoned", "prone", "frightened"], target: ["restrained"] });
  assert.equal(r.mode, null);
  assert.equal(r.why, "straight roll: advantage (target restrained) and disadvantage (frightened, poisoned, prone) cancel");
  // the roller's own choice is one more source
  const chose = C.d20({ kind: "check", self: ["poisoned"], requested: "adv" });
  assert.equal(chose.mode, null);
  assert.equal(chose.why, "straight roll: advantage (chosen) and disadvantage (poisoned) cancel");
  assert.equal(C.d20({ kind: "check", self: ["poisoned"], requested: "dis" }).why, "disadvantage: chosen, poisoned");
  assert.equal(mode({ kind: "attack", self: ["invisible"], target: ["invisible"] }), null);
  assert.equal(mode({ kind: "attack", self: ["invisible"], target: ["stunned", "restrained"] }), "adv");
  // no condition: the choice alone, and nothing to explain
  assert.deepEqual([mode({ kind: "check", requested: "adv" }), C.d20({ kind: "check", requested: "adv" }).why], ["adv", ""]);
  assert.deepEqual([mode({ kind: "check" }), C.d20({ kind: "check", requested: "nonsense" }).mode], [null, null]);
});

test("ability checks and initiative: frightened, poisoned and exhaustion; saves are not checks", () => {
  for (const c of ["frightened", "poisoned", "exhaustion 1", "exhaustion 4"]) {
    assert.equal(mode({ kind: "check", self: [c] }), "dis", c);
    assert.equal(mode({ kind: "initiative", ability: "dex", self: [c] }), "dis", c);
  }
  assert.equal(mode({ kind: "check", self: ["blinded", "prone", "restrained", "paralyzed"] }), null);
  assert.equal(mode({ kind: "save", ability: "wis", self: ["poisoned", "frightened", "exhaustion 2"] }), null);
});

test("saving throws: Strength and Dexterity fail automatically when paralyzed, petrified, stunned or unconscious", () => {
  for (const c of ["paralyzed", "petrified", "stunned", "unconscious"]) {
    for (const ability of ["str", "dex"]) {
      const r = C.d20({ kind: "save", ability, self: [c] });
      assert.equal(r.autoFail, c);
      assert.equal(r.why, "automatic failure: " + c);
    }
    for (const ability of ["con", "int", "wis", "cha"]) assert.equal(C.d20({ kind: "save", ability, self: [c] }).autoFail, null, c + " " + ability);
  }
  assert.equal(mode({ kind: "save", ability: "dex", self: ["restrained"] }), "dis");
  assert.equal(mode({ kind: "save", ability: "str", self: ["restrained"] }), null);
  assert.throws(() => C.d20({ kind: "save", self: [] }), /needs its ability/);
  assert.throws(() => C.d20({ kind: "damage" }), /Unsupported/);
});

test("the exhaustion ladder: each level includes the ones below it", () => {
  const at = n => n ? ["exhaustion " + n] : [];
  const row = n => [mode({ kind: "check", self: at(n) }), mode({ kind: "attack", self: at(n) }), mode({ kind: "save", ability: "con", self: at(n) }),
    mode({ kind: "death-save", self: at(n) }), C.speed(at(n), 30).speed];
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(row), [
    [null, null, null, null, 30],
    ["dis", null, null, null, 30],
    ["dis", null, null, null, 15],
    ["dis", "dis", "dis", "dis", 15],
    ["dis", "dis", "dis", "dis", 15],
    ["dis", "dis", "dis", "dis", 0],
    ["dis", "dis", "dis", "dis", 0]]);
  assert.deepEqual(C.speed(["exhaustion 2"], 25), { speed: 12, reasons: ["exhaustion 2 (speed halved)"] });
});

test("speed 0 and the conditions that stop actions", () => {
  for (const c of ["grappled", "restrained", "paralyzed", "petrified", "stunned", "unconscious"]) assert.deepEqual(C.speed([c], 30), { speed: 0, reasons: [c] });
  assert.deepEqual(C.speed(["grappled", "exhaustion 5"], 30), { speed: 0, reasons: ["grappled", "exhaustion 5"] });
  for (const c of ["prone", "poisoned", "blinded", "frightened", "incapacitated", "exhaustion 1"]) assert.equal(C.speed([c], 30).speed, 30, c);
  assert.equal(C.speed([], undefined).speed, 30);
  for (const c of ["incapacitated", "paralyzed", "petrified", "stunned", "unconscious"]) {
    assert.equal(C.incapacitated([c]), c);
    assert.equal(C.d20({ kind: "attack", self: [c] }).cannotAct, c);
  }
  assert.equal(C.incapacitated(["prone", "grappled"]), null);
});

test("an unconscious creature counts as prone: from farther than 5 feet the two cancel, and a prone chip as well changes nothing", () => {
  assert.deepEqual(C.d20({ kind: "attack", target: ["unconscious"], near: true }).advantage, ["target unconscious", "target prone (unconscious) within 5 feet"]);
  const far = C.d20({ kind: "attack", target: ["unconscious"], near: false });
  assert.deepEqual([far.mode, far.why], [null, "straight roll: advantage (target unconscious) and disadvantage (target prone (unconscious) beyond 5 feet) cancel"]);
  assert.deepEqual(C.d20({ kind: "attack", target: ["unconscious", "prone"], near: false }).disadvantage, ["target prone beyond 5 feet"], "counted once");
  assert.equal(C.d20({ kind: "attack", target: ["unconscious"] }).mode, "adv", "distance not known: the unconscious advantage alone");
  // the creature's own rolls are not changed by the prone it falls into: it takes no actions anyway
  assert.equal(C.d20({ kind: "check", self: ["unconscious"] }).mode, null);
});

test("a hit on a paralyzed or unconscious creature from within 5 feet is a critical hit", () => {
  assert.equal(C.d20({ kind: "attack", target: ["paralyzed"], near: true }).critical, "target paralyzed within 5 feet");
  assert.equal(C.d20({ kind: "attack", target: ["unconscious"], near: false }).critical, null);
  assert.equal(C.d20({ kind: "attack", target: ["stunned"], near: true }).critical, null);
  assert.match(C.d20({ kind: "attack", target: ["paralyzed"] }).why, /a hit from within 5 feet is a critical hit/);
});

test("taking a condition off takes its effects with it: the rules read only the list given", () => {
  const conds = ["poisoned", "grappled", "exhaustion 3"];
  assert.deepEqual([mode({ kind: "check", self: conds }), C.speed(conds, 30).speed], ["dis", 0]);
  const after = conds.filter(c => c === "poisoned");
  assert.deepEqual([mode({ kind: "attack", self: after }), C.speed(after, 30).speed], ["dis", 30]);
  assert.deepEqual([mode({ kind: "attack", self: [] }), C.speed([], 30).speed, C.d20({ kind: "save", ability: "dex", self: [] }).autoFail], [null, 30, null]);
  // unknown or malformed lists are no conditions
  assert.deepEqual([C.speed("grappled", 30).speed, mode({ kind: "check", self: [null, 7, "exhaustion 9"] })], [30, null]);
});

test("what a roll's label says it is", () => {
  assert.deepEqual(C.kindOf("Strength save"), { kind: "save", ability: "str" });
  assert.deepEqual(C.kindOf("DEX save"), { kind: "save", ability: "dex" });
  assert.deepEqual(C.kindOf("wis check"), { kind: "check", ability: "wis" });
  assert.deepEqual(C.kindOf("Sleight of Hand"), { kind: "check", ability: null });
  assert.deepEqual(C.kindOf("Initiative"), { kind: "initiative", ability: "dex" });
  assert.deepEqual(C.kindOf("Death save"), { kind: "death-save", ability: null });
  assert.deepEqual(C.kindOf("Longsword to hit"), { kind: "attack", ability: null });
  assert.deepEqual(C.kindOf("Spell attack"), { kind: "attack", ability: null });
  for (const s of ["Longsword damage", "Lucky number", "", "Strong save", null]) assert.equal(C.kindOf(s), null, String(s));
});

test("combat movement allowance: exhaustion 2 halves it, speed 0 conditions empty it, and removing them restores it", () => {
  const token = { id: "a", sheetId: "h", map: "/hall", kind: "player", conds: [] };
  const state = { tokens: [token, { id: "b", map: "/hall" }], sheets: [{ id: "h", owner: "P", speed: 30 }], init: { "/hall": { round: 1, turn: 0, order: [{ tokenId: "a" }, { tokenId: "b" }] } } };
  const ledger = Combat.create(), owner = () => null, left = () => ledger.remaining(state, token, "P", owner);
  assert.equal(left(), 30);
  token.conds = ["exhaustion 2"];
  assert.equal(left(), 15);
  assert.equal(ledger.add(state, token, "P", owner, 20), "You have moved 20 feet this turn. That is 5 more than your 15.");
  assert.equal(ledger.dash(state, token, "P", owner), "Dash used. You can move twice your speed this turn.");
  assert.equal(left(), 10, "Dash doubles the halved speed");
  token.conds = ["grappled"];
  assert.equal(left(), 0);
  token.conds = [];
  assert.equal(left(), 40, "the full speed, doubled by the Dash, less the 20 feet moved");
});

test("more sources (the active effects on the roller) count and cancel like the conditions", () => {
  const extra = { advantage: ["effect Foresight"], disadvantage: [] };
  assert.deepEqual([C.d20({ kind: "check", extra }).mode, C.d20({ kind: "check", extra }).why], ["adv", "advantage: effect Foresight"]);
  const both = C.d20({ kind: "check", self: ["poisoned", "frightened"], extra });
  assert.deepEqual([both.mode, both.why], [null, "straight roll: advantage (effect Foresight) and disadvantage (frightened, poisoned) cancel"]);
  const dis = C.d20({ kind: "save", ability: "wis", requested: "adv", extra: { disadvantage: ["effect Bane"] } });
  assert.deepEqual([dis.mode, dis.why], [null, "straight roll: advantage (chosen) and disadvantage (effect Bane) cancel"]);
  // an effect does not lift an automatic failure, and anything that is not a list of words is ignored
  assert.equal(C.d20({ kind: "save", ability: "dex", self: ["stunned"], extra }).autoFail, "stunned");
  assert.equal(C.d20({ kind: "check", extra: { advantage: "x", disadvantage: [7, ""] } }).mode, null);
});
