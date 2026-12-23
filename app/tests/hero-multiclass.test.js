"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const crypto = require("node:crypto");
const source = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");
const state = { sheets: [], campaign: {} };
const { cleanSheet, partyL, monsterL } = vm.runInNewContext(
  source.slice(source.indexOf("const num ="), source.indexOf("const CONDS =")) +
    "\n({ cleanSheet, partyL, monsterL })",
  { crypto, state, require: p => require(path.resolve(__dirname, "..", p)) }
);
const legacy = { id: "hero123", name: "Hero", cls: "Custom Fighter", level: 7, hitDice: "7d10", hp: 35, hpMax: 40 };
const classes = [{ classId: "fighter", level: 3 }, { classId: "wizard", level: 1 }];
const plain = v => JSON.parse(JSON.stringify(v));
test("legacy manual sheet retains its class, level and hit dice without migration", () => {
  const s = cleanSheet(legacy);
  for (const [key, value] of Object.entries(legacy)) assert.equal(s[key], value);
  assert.equal(Object.hasOwn(s, "classes"), false);
  assert.deepEqual(plain(cleanSheet(plain(s))), plain(s));
});
test("multiclass sheet round trips with derived class label, level and hit dice", () => {
  const s = cleanSheet({ ...legacy, classes, level: 19, hitDice: "junk" });
  assert.deepEqual(plain(s.classes), classes);
  assert.equal(s.cls, "Fighter 3 / Wizard 1");
  assert.equal(s.level, 4);
  assert.equal(s.hitDice, "3d10 + 1d6");
  assert.deepEqual(plain(cleanSheet(plain(s))), plain(s));
});
test("derived total level feeds existing party and monster scaling", () => {
  state.sheets = [cleanSheet({ ...legacy, level: 1 }), cleanSheet({ ...legacy, level: 1, classes })];
  assert.equal(partyL(), 3, "levels 1 and 4: the average, halves up");
  assert.equal(monsterL(), 3);
  state.campaign.lockL = 2;
  assert.equal(monsterL(), 2);
  delete state.campaign.lockL;
});
test("combined levels above 20 are refused rather than clamped", () => {
  assert.throws(() => cleanSheet({ ...legacy, classes: [{ classId: "fighter", level: 20 }, { classId: "wizard", level: 1 }] }), /20/);
});
test("junk class entries are dropped and duplicate valid entries are combined", () => {
  const s = cleanSheet({ ...legacy, classes: [null, "fighter", {}, { classId: "constructor", level: 1 }, { classId: "rogue", level: -1 }, { classId: "rogue", level: 1.5 }, { classId: "rogue", level: "2" }, ...classes, { classId: "fighter", level: 2 }] });
  assert.deepEqual(plain(s.classes), [{ classId: "fighter", level: 5 }, { classId: "wizard", level: 1 }]);
  assert.equal(s.level, 6);
  assert.equal(s.hitDice, "5d10 + 1d6");
  assert.equal(Object.hasOwn(cleanSheet({ ...legacy, classes: [null, {}] }), "classes"), false);
});
