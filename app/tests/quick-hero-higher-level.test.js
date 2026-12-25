// Run from repository root: node --test app/tests/quick-hero-higher-level.test.js
// A hero the quick maker makes above level 1 gets what the levels between give: ability improvements, a path, features and
// spells, as if it had levelled up with "Choose for me" each time.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { fixture } = require("./darkness-kit");

// the quick maker's own code (client/player.js): the kit sheet, and what its Save does to a hero above level 1
const src = fs.readFileSync(path.join(__dirname, "..", "client", "player.js"), "utf8").replace(/\r/g, "");
const page = vm.runInNewContext("const mod = s => Math.floor((s - 10) / 2), sg = n => (n >= 0 ? '+' : '') + n;\n" + src.slice(src.indexOf("const KITS ="), src.indexOf("let mhSave")) + "\n({ KITS, kitSheet, addCasterKit })");
const mod = n => Math.floor((n - 10) / 2);
function quick(id, name, chosen) {
  const total = chosen.reduce((n, c) => n + c.level, 0), s = { id, ...JSON.parse(JSON.stringify(page.kitSheet(name, chosen[0].name))), classes: chosen.map(c => ({ classId: c.name.toLowerCase(), level: c.level })), level: total };
  s.cls = chosen.map(c => c.name + " " + c.level).join(" / ");
  page.addCasterKit(s, chosen);
  if (chosen.some(c => page.KITS[c.name].cast)) s.casting = { auto: true };
  if (total > 1) {
    const hpGain = chosen.reduce((n, c, i) => n + (c.level - (i === 0 ? 1 : 0)) * Math.max(1, page.KITS[c.name].die / 2 + 1 + mod(s.abil.con)), 0);
    s.hp += hpGain; s.hpMax += hpGain;
    for (const x of s.attacks) x.hit += 2 + Math.floor((total - 1) / 4) - 2;
  }
  return JSON.parse(JSON.stringify(s));
}
const sum = a => Object.values(a).reduce((n, x) => n + x, 0);

test("every class made at level 5 has its level 4 ability improvement, its path, its features and its spells", async t => {
  const f = await fixture(t, { configuration: null });
  let n = 0;
  for (const cls of Object.keys(page.KITS)) {
    const id = "hero-q" + String(++n).padStart(2, "0"), sent = quick(id, "Hero " + n, [{ name: cls, level: 5 }]), one = JSON.parse(JSON.stringify(page.kitSheet("x", cls)));
    await f.dm({ type: "sheet", owner: "Player One", sheet: sent }); await f.sync(f.watcher);
    const s = f.watcher.state().sheets.find(x => x.id === id), c = cls.toLowerCase();
    assert.deepEqual([s.level, s.cls, s.classes], [5, cls + " 5", [{ classId: c, level: 5 }]], cls);
    assert.equal(sum(s.abil), sum(one.abil) + 2, cls + ": the level 4 improvement: " + JSON.stringify(s.abil));
    assert.ok(s.growth && s.growth.subclasses && s.growth.subclasses[c], cls + " has a path: " + JSON.stringify(s.growth));
    assert.match(s.features, new RegExp(cls + " 5:"), cls); assert.match(s.features, new RegExp(cls + " 2:"), cls);
    assert.ok(s.hpMax >= sent.hpMax && s.hpMax <= sent.hpMax + 10 && s.hp === s.hpMax, cls + " hit points " + sent.hpMax + " → " + s.hpMax);
    assert.equal(new Set(s.attacks.map(a => a.name)).size, s.attacks.length, cls + ": no row twice");
    const weapon = s.attacks.find(a => a.name === one.attacks[0].name), was = one.attacks[0];
    assert.ok(weapon && weapon.hit >= was.hit + 1 && weapon.hit <= was.hit + 2, cls + " " + was.name + " +" + was.hit + " → +" + (weapon && weapon.hit) + " (proficiency +3, and the score it uses when that grew)");
    if (page.KITS[cls].cast && !["Paladin", "Ranger"].includes(cls)) assert.ok(s.casting.spells.length > (cls === "Warlock" ? 5 : 7), cls + " spells: " + s.casting.spells.map(x => x.id).join(", "));
    assert.equal(s.levelsOwed, undefined);
  }
});

test("a hero made of two classes gets both classes' levels, and a level 1 hero is left exactly as the maker made it", async t => {
  const f = await fixture(t, { configuration: null });
  await f.dm({ type: "sheet", owner: "Player One", sheet: quick("hero-q20", "Two", [{ name: "Fighter", level: 4 }, { name: "Wizard", level: 2 }]) });
  const base = quick("hero-q21", "One", [{ name: "Rogue", level: 1 }]);
  await f.dm({ type: "sheet", owner: "Player Two", sheet: base }); await f.sync(f.watcher);
  const two = f.watcher.state().sheets.find(x => x.id === "hero-q20"), one = f.watcher.state().sheets.find(x => x.id === "hero-q21");
  assert.deepEqual([two.cls, two.level, two.hitDice, two.spellAbil], ["Fighter 4 / Wizard 2", 6, "4d10 + 2d6", "int"]);
  assert.equal(sum(two.abil), sum(page.kitSheet("x", "Fighter").abil) + 2, "the fighter's level 4 improvement");
  assert.match(two.features, /Fighter 3:/); assert.match(two.features, /Wizard 1 \(level 5\):/); assert.match(two.features, /Arcane Recovery/);
  assert.ok(two.casting.spells.some(x => x.id === "magic-missile"), JSON.stringify(two.casting));
  assert.equal(new Set(two.attacks.map(a => a.name)).size, two.attacks.length);
  assert.deepEqual([one.level, one.abil, one.attacks, one.hpMax, one.features], [1, base.abil, base.attacks, base.hpMax, base.features]);
});
