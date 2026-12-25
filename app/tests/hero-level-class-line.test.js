// Run from repository root: node --test app/tests/hero-level-class-line.test.js
// A hand-filled hero of two classes whose class line carries its paths in brackets and who has no class list: every level
// gives its hit points, its hit die and the class's level, whether the table gives the level or the player takes it.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const LevelUp = require("../engine/level-up.js");
const Legacy = require("../engine/legacy-level.js");
const BuildSheet = require("../engine/build-sheet.js");
const HandSpells = require("../engine/hand-spells.js");
const HeroSpells = require("../engine/hero-spells.js");
const Play = require("../engine/encounter-play.js");

const srd = Object.fromEntries(["weapons", "armor", "gear", "tools", "packs", "magic-items", "spells", "feats", "conditions"].map(n => [n, require("../catalogs/srd-5.1/" + n + ".json")]));
const catalogs = BuildSheet.catalogsFor(srd, []);
const LINE = "Cleric 2 (Life) / Druid 2 (Circle of the Moon)";
const hero = () => ({ id: "test-hero-two", name: "Test Hero", cls: LINE, level: 4, hpMax: 27, hp: 27, hitDice: "4d8", ac: 16,
  abil: { str: 10, dex: 12, con: 14, int: 10, wis: 16, cha: 10 }, skills: { Insight: 1, Medicine: 1 }, attacks: [{ name: "Old Hammer", hit: 4, dmg: "1d6 bludgeoning" }], features: "Channel Divinity\nWild Shape", spells: "", spellAbil: "wis" });
const clone = v => JSON.parse(JSON.stringify(v));

test("the table gives levels 5 to 8 with nobody at the hero's screen: hit points, hit dice and the first class's number grow each time", () => {
  let s = hero();
  for (let to = 5; to <= 8; to++) {
    const before = clone(s);
    s.level = to;
    const r = Legacy.relevel(before, s);
    assert.equal(r.hpKnown, true, "level " + to);
    assert.equal(s.hpMax, 27 + (to - 4) * 7, "the cleric's d8: 5 and Constitution 2, at level " + to);
    assert.equal(s.hp, s.hpMax);
    assert.equal(s.hitDice, to + "d8");
    assert.equal(s.cls, `Cleric ${to - 2} (Life) / Druid 2 (Circle of the Moon)`, "the paths in brackets stay as typed");
    assert.deepEqual(Legacy.rowsOf(s), [{ classId: "cleric", level: to - 2 }, { classId: "druid", level: 2 }]);
    assert.match(Legacy.note(s.name, r), new RegExp(`HP ${s.hpMax - 7} → ${s.hpMax}`));
  }
  assert.deepEqual([s.ac, s.attacks[0].hit, s.attacks[0].dmg, s.abil.wis], [16, 4, "1d6 bludgeoning", 16], "what the player typed is as it was");
  assert.equal(Play.classLevel(s, "cleric"), 6);
  assert.deepEqual(HandSpells.slotsOf(s, catalogs), { 1: 4, 2: 3, 3: 3, 4: 2 }, "and its spell slots follow the line: a caster of level 8");
});

test("a sheet whose line fell behind its level is read again, and the player's own level-ups give everything, to the class the player picks", () => {
  // as a game left it: level 5, the line still counts 4, the hit dice still say 4d8
  let s = { ...hero(), level: 5, hpMax: 34, hp: 20 };
  assert.deepEqual(Legacy.rowsOf(s), [{ classId: "cleric", level: 3 }, { classId: "druid", level: 2 }], "the level the line does not count is the first class's");
  const grows = ["druid", "druid", "cleric"];
  for (const [i, classId] of grows.entries()) {
    const to = 6 + i, plan = LevelUp.plan(s, catalogs, { classId });
    assert.deepEqual([plan.kind, plan.classId, plan.to, plan.hp.gain], ["hand", classId, to, 7], "level " + to);
    assert.equal(plan.classes.length, 2, "the level-up screen asks which class grows");
    const done = LevelUp.apply(s, catalogs, { classId }), hpBefore = s.hpMax;
    s = done.sheet;
    assert.equal(s.level, to);
    assert.equal(s.hpMax, hpBefore + 7);
    assert.equal(s.hitDice, to + "d8");
    assert.match(LevelUp.note(s.name, done.plan, done.lines), new RegExp(`HP ${hpBefore} → ${s.hpMax}`));
  }
  assert.deepEqual(s.classes, [{ classId: "cleric", level: 4 }, { classId: "druid", level: 4 }]);
  assert.equal(s.cls, "Cleric 4 / Druid 4");
  assert.deepEqual(s.growth.subclasses, { cleric: "life", druid: "moon" }, "the paths the line named are kept as the hero's paths");
  const slots = Object.fromEntries(BuildSheet.trackers(HeroSpells.derivedOf(s, catalogs)).filter(k => k.group === "slot").map(k => [k.level, k.max]));
  assert.deepEqual(slots, { 1: 4, 2: 3, 3: 3, 4: 2 }, "a caster of level 8: the slots the sheet counts follow");
  assert.deepEqual([s.ac, s.attacks[0].name], [16, "Old Hammer"]);
});

test("a line that cannot be read as classes is still left alone", () => {
  assert.equal(Legacy.rowsOf({ cls: "Star Knight 3", level: 5 }), null);
  assert.equal(Legacy.rowsOf({ cls: "Fighter 6 / Wizard 2", level: 5 }), null, "more levels in the line than the hero has: nothing is guessed");
  assert.deepEqual(Legacy.rowsOf({ cls: "Fighter 3 (Champion)", level: 5 }), [{ classId: "fighter", level: 5 }]);
});

test("a class line longer than 40 letters is kept whole when the sheet is saved", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "server.js"), "utf8");
  assert.match(src, /cls: t\(a\.cls, 120\)/);
  const Legacy = require("../engine/legacy-level.js");
  const s = { name: "Hero", cls: "Cleric 2 (Life) / Druid 2 (Circle of the Moon)", level: 4, hp: 27, hpMax: 27, hitDice: "4d8", abil: { con: 14 } };
  for (let i = 0; i < 3; i++) { const before = JSON.parse(JSON.stringify(s)); s.level++; Legacy.relevel(before, s); }
  assert.equal(s.hpMax, 48);
  assert.equal(s.hitDice, "7d8");
});
