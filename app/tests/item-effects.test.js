// Run from repository root: node --test app/tests/item-effects.test.js
// What the effects list of a thing does on a hero's sheet, and what stays with the table.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const Items = require("../engine/item-effects.js");
const Candy = require("../engine/candy-effects.js");
const Ledger = require("../engine/campaign-ledger.js");
const BuildSheet = require("../engine/build-sheet.js");
const { deriveSheet } = require("../engine/derive-sheet.js");
const Save = require("../engine/save-rules.js");
const Kinds = require("../engine/homebrew-kinds.js");
const RulesCatalog = require("../engine/rules-catalog.js");

const SRD = path.join(__dirname, "..", "catalogs", "srd-5.1"), srd = Object.fromEntries(["weapons", "armor", "gear", "tools", "packs", "mounts-vehicles", "magic-items", "spells", "feats", "conditions"].map(f => [f, JSON.parse(fs.readFileSync(path.join(SRD, f + ".json"), "utf8"))]));
const HALLOWEEN = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion", "content");
const add = (stat, value, more) => ({ kind: "add", stat, value, ...more });
const build = more => BuildSheet.cleanBuild({ version: 1, ruleset: "5e-2014", race: { id: "human" }, baseAbilities: { str: 14, dex: 12, con: 13, int: 10, wis: 10, cha: 8 }, advancement: [{ classId: "fighter" }, { classId: "fighter" }, { classId: "fighter" }], ...more });
const things = list => BuildSheet.catalogsFor(srd, list);
const wearing = (data, more = {}) => deriveSheet(build({ equipment: [{ id: "custom:magic-item:ring", equipped: true, ...more }] }), things([{ id: "custom:magic-item:ring", kind: "magic-item", name: "Ring", source: "custom", ...data }]));

test("numbers, resistances, skills and helps of a thing are on the sheet while it is worn", () => {
  const plain = deriveSheet(build(), things([]));
  const d = wearing({ effects: [add("ac", 1), add(["saves", "speed"], 5), add("ability.con", 2), { kind: "defense", damage: "fire", mode: "resistance" }, { kind: "grant", category: "skill", id: "sleight-of-hand" },
    { kind: "roll-mode", roll: ["check.stealth", "death-save"], mode: "advantage" }, { kind: "condition-immunity", id: "charmed" }, add("criticalThreshold", -1)] });
  assert.deepEqual([d.ac.value - plain.ac.value, d.proficiencies.saves.wis.bonus - plain.proficiencies.saves.wis.bonus, d.speed - plain.speed, d.abilities.con.score - plain.abilities.con.score, d.hp.max - plain.hp.max, d.criticalRange], [1, 5, 5, 2, 3, plain.criticalRange - 1]);
  assert.deepEqual(d.resistances, ["fire"]);
  assert.equal(d.proficiencies.skills["Sleight of Hand"].proficient, true);
  assert.deepEqual(d.lasting, [{ name: "Ring", lasting: true, until: "always", checkAdvOn: ["Stealth"], deathAdv: true, immune: ["charmed"] }]);
  const off = { equipped: false };
  assert.equal(wearing({ effects: [add("ac", 1)] }, off).ac.value, plain.ac.value, "carried, not worn");
  assert.equal(wearing({ attunement: true, effects: [add("ac", 1)] }).ac.value, plain.ac.value, "not attuned");
  assert.equal(wearing({ attunement: true, effects: [add("ac", 1)] }, { attuned: true }).ac.value, plain.ac.value + 1);
});

test("a number in a field of its own is never counted twice", () => {
  const plain = deriveSheet(build(), things([]));
  assert.equal(wearing({ acBonus: 1, effects: [add("ac", 1)] }).ac.value, plain.ac.value + 1);
  assert.equal(wearing({ saveBonus: 2, effects: [add("saves", 2), add("ac", 1)] }).proficiencies.saves.wis.bonus, plain.proficiencies.saves.wis.bonus + 2);
  const sword = { id: "custom:weapon:edge", kind: "weapon", name: "Edge", source: "custom", category: "martial", weaponKind: "melee", damage: "1d8", damageType: "slashing", properties: [] };
  const hit = data => { const d = deriveSheet(build({ equipment: [{ id: sword.id, equipped: true }, { id: "longsword", equipped: false }] }), things([{ ...sword, ...data }])); return d.attacks.find(a => a.name.startsWith("Edge")).toHit; };
  assert.equal(hit({ effects: [add("attack", 1)] }) - hit({}), 1);
  assert.equal(hit({ attackBonus: 1, effects: [add("attack", 1)] }) - hit({}), 1);
});

test("a fixed score is the least it can be, and two things that fix a number do not cancel everything", () => {
  assert.equal(wearing({ effects: [{ kind: "set", stat: "ability.str", value: 19 }] }).abilities.str.score, 19);
  assert.equal(wearing({ effects: [{ kind: "set", stat: "ability.str", value: 10 }] }).abilities.str.score, 15);
  const two = deriveSheet(build({ equipment: ["a", "b"].map(x => ({ id: "custom:magic-item:" + x, equipped: true })) }), things([["a", 40], ["b", 50]].map(([x, value]) => ({ id: "custom:magic-item:" + x, kind: "magic-item", name: x, source: "custom", effects: [{ kind: "set", stat: "speed", value }, add("ac", 1)] }))));
  assert.equal(two.speed, 50);
  assert.equal(two.warnings.some(w => w.code === "effects-conflict"), false);
});

test("what needs a moment, a choice, a die or somebody else stays with the table", () => {
  const left = e => Items.read({ id: "x", name: "X", effects: [e] }).left.length;
  for (const more of [{ when: "in the dark" }, { choose: 1 }, { action: "action" }, { usedUp: true }, { target: "one willing ally" }, { stage: "mastered" }, { duration: { kind: "rounds", rounds: 10 } }, { duration: { kind: "event", event: "campaign-end" } }, { highest: 20 }, { concentration: true }])
    assert.equal(left(add("ac", 1, more)), 1, JSON.stringify(more));
  assert.equal(left(add("ac", 1, { duration: { kind: "permanent" }, target: "the wearer" })), 0);
  assert.equal(left({ kind: "other", text: "It hums." }), 1);
  assert.equal(left({ kind: "roll-mode", roll: "attack.ranged", mode: "advantage" }), 1);
  assert.equal(left({ kind: "roll-mode", roll: "attack", mode: "disadvantage" }), 1);
  const later = Items.read({ effects: [add("ac", 1, { level: 5 })] }, { level: 4 });
  assert.deepEqual([later.bag, later.left], [{}, []]);
  assert.deepEqual(Items.read({ effects: [add("ac", 1, { levels: [{ level: 5, value: 2 }] })] }, { level: 6 }).bag, { acBonus: 2 });
  // a candy or a potion does nothing by being carried
  assert.deepEqual(Items.read({ consumable: true, effects: [add("ac", 1)] }).bag, {});
});

test("uses and charges that a rest brings back have a counter, and a spell of its own a use", () => {
  const d = wearing({ charges: { max: 4, recharge: "long rest" }, effects: [{ kind: "grant", category: "spell", id: "fear", uses: 1, recharge: "long rest" }, { kind: "heal", name: "Warm Light", dice: "2d4", action: "action", uses: 2, recharge: "short rest" }] });
  const counters = BuildSheet.trackers(d).map(t => [t.name, t.max, t.recharge]);
  assert.ok(counters.some(c => c.join() === "Ring: charges,4,long-rest"), JSON.stringify(counters));
  assert.ok(counters.some(c => c.join() === "Ring: Warm Light,2,short-or-long-rest"));
  assert.ok(counters.some(c => c.join() === "Fear,1,long-rest"));
  assert.equal(BuildSheet.trackers(wearing({ charges: { max: 7, recharge: "dawn" } })).some(t => /charges/.test(t.name)), false, "dawn stays with the table");
});

test("a feat with effects: the sheet has them, and homebrew names only the rest as the DM's part", () => {
  const data = { text: "Tough as nails.", effects: [add("hpMax", 4), add("ability.con", 1, { highest: 20 }), { kind: "reroll", roll: "save", when: "a save fails" }] };
  const option = Kinds.optionOf({ kind: "feat", id: "nails", name: "Nails", data });
  assert.equal(option.effects.length, 3);
  assert.equal(option.manual.length, 1); assert.doesNotMatch(option.manual[0], /hpMax|hit point max/i);
  assert.equal(Kinds.optionOf({ kind: "feat", id: "a", name: "A", data: { text: "x", effects: [add("ac", 1)] } }).manual, undefined);
  const id = "hb-x:feat:nails", plain = deriveSheet(build(), things([])), d = deriveSheet(build({ feats: [id] }), things([{ ...option, id, source: "homebrew" }]));
  assert.equal(d.hp.max - plain.hp.max, 4);
  assert.equal(d.abilities.con.score, 15);
});

test("resistance, immunity and vulnerability of a built hero count when it is hurt", () => {
  assert.equal(Save.taken({ resistances: ["fire"] }, "fire", 9), 4);
  assert.equal(Save.taken({ immunities: ["cold"] }, "cold", 9), 0);
  assert.equal(Save.taken({ resistances: ["cold"], vulnerabilities: ["cold"] }, "cold", 9), 8);
  assert.equal(Save.taken({ resistances: ["fire"] }, "fire", 9, { resist: ["fire"] }), 4, "resistance from two sources counts once");
  assert.equal(Save.taken({ resistances: ["fire"] }, "cold", 9), 9);
});

test("the campaign's collection: candy with the magic items, Tricks with the rules, and the old ids still found", () => {
  const cat = RulesCatalog.createRulesCatalog({ srd, campaign: fs.readFileSync(path.join(HALLOWEEN, "rules-catalog.json"), "utf8"), collection: fs.readFileSync(path.join(HALLOWEEN, "collection.json"), "utf8") });
  assert.deepEqual(cat.warnings, []);
  const names = (kind, o) => cat.list(kind, o).filter(x => x.source === "campaign").map(x => x.name);
  assert.ok(names("magic-item").includes("Candy of Strength")); assert.equal(names("item").some(n => /Candy|Trick|Essence of/.test(n)), false);
  assert.ok(names("ability").includes("Trick of Weakness"));
  assert.equal(names("magic-item").some(n => /Essence/.test(n)), false, "the DM's stay the DM's");
  assert.ok(names("magic-item", { role: "dm" }).some(n => /Essence/.test(n)));
  assert.equal(cat.get("campaign:item:candy-of-strength").replaced, true);
  assert.ok(cat.list("item", { replaced: true }).some(x => x.id === "campaign:item:candy-of-strength"));
  const broken = RulesCatalog.createRulesCatalog({ srd, campaign: fs.readFileSync(path.join(HALLOWEEN, "rules-catalog.json"), "utf8"), collection: "{" });
  assert.equal(broken.campaignLoaded, true); assert.match(broken.warnings.join(), /collection left out/);
});

// ----- candy -----
const collection = new Map(JSON.parse(fs.readFileSync(path.join(HALLOWEEN, "collection.json"), "utf8")).entries.map(e => [e.id, e])), entryOf = id => collection.get(id) || null;
const eaten = (name, stat, delta, more) => ({ kind: "treat", state: "used", eater: "a", name, stat, delta, onSheet: true, ...more });
test("candy: every row of the table and the campaign's own entry for it say the same", () => {
  const table = JSON.parse(fs.readFileSync(path.join(HALLOWEEN, "candy.json"), "utf8"));
  for (const row of table.treats.filter(r => r.stat)) {
    const c = { candyLog: [eaten(row.name, row.stat, row.delta)] };
    assert.deepEqual(Candy.treats(c, "a", entryOf), Candy.treats(c, "a", null), row.name);
    assert.equal(Candy.treats(c, "a", entryOf).length, 1);
  }
});
test("candy on a built hero: worked out from the build, with hit points, and off again", () => {
  const cats = things([]), sheet = { id: "a", build: build(), level: 3 }, derive = s => BuildSheet.applyBuild(s, cats);
  derive(sheet); sheet.hp = sheet.hpMax - 2;
  const start = JSON.parse(JSON.stringify(sheet)), con = { candyLog: [1, 2].map(() => eaten("Candy of Constitution", "con", 1)).concat(eaten("Candy of Protection", "ac", 1), eaten("Candy of Critical Focus", "crit", 1)) };
  const done = Candy.write(sheet, Candy.treats(con, "a", entryOf), null, derive);
  assert.equal(done.changed, true);
  assert.deepEqual([sheet.abil.con, sheet.hpMax, sheet.hp, sheet.ac], [16, start.hpMax + 3, start.hp + 3, start.ac + 1]);
  assert.equal(deriveSheet(sheet.build, cats).criticalRange, deriveSheet(start.build, cats).criticalRange - 1);
  assert.equal(Candy.write(sheet, Candy.treats(con, "a", entryOf), null, derive).changed, false, "once only");
  BuildSheet.cleanBuild(sheet.build); assert.deepEqual(BuildSheet.cleanBuild(sheet.build).effects, sheet.build.effects, "a save by the player keeps them");
  Candy.write(sheet, [], null, derive);
  assert.deepEqual(sheet, start);
});
test("the hero as it is without candy keeps the numbers of a homebrew thing whose collection is not there at this moment", () => {
  const ring = { kind: "item", id: "hb-lab:item:ring", name: "Ring", source: "homebrew", attunement: false, acBonus: 1 }, there = things([ring]), gone = things([]);
  const sheet = { id: "a", hp: 12, build: build({ equipment: [{ id: ring.id, equipped: true }] }) }; BuildSheet.applyBuild(sheet, there);
  const start = JSON.parse(JSON.stringify(sheet)), c = { candyLog: [eaten("Candy of Constitution", "con", 3), eaten("Candy of Protection", "ac", 1)] };
  Candy.write(sheet, Candy.treats(c, "a", entryOf), null, sh => BuildSheet.applyBuild(sh, there)); assert.equal(sheet.ac, start.ac + 1);
  const eatenNow = JSON.parse(JSON.stringify(sheet));
  for (const catalogs of [there, gone]) assert.deepEqual(Candy.without(sheet, null, sh => BuildSheet.applyBuild(sh, catalogs)), start);
  assert.deepEqual(sheet, eatenNow, "the hero of the game is not touched");
});
test("candy on a hand-filled sheet is written on its numbers, within bounds, and taken off exactly", () => {
  const sheet = { id: "a", level: 4, abil: { str: 30, con: 13, dex: 10 }, ac: 15, speed: 30, hp: 30, hpMax: 32 }, start = JSON.parse(JSON.stringify(sheet));
  const c = { candyLog: [eaten("Candy of Constitution", "con", 1), eaten("Candy of Strength", "str", 1), eaten("Candy of Speed", "speed", 1), eaten("Candy of Power", "attack", 1)] }, list = Candy.treats(c, "a", entryOf);
  const { record } = Candy.write(sheet, list, null, () => {});
  assert.deepEqual([sheet.abil, sheet.speed, sheet.hp, sheet.hpMax], [{ str: 30, con: 14, dex: 10 }, 31, 34, 36]);
  assert.equal(Candy.attackOf(list), 1);
  assert.equal(Candy.write(sheet, list, record, () => {}).changed, false);
  sheet.ac = 17; // the player puts on better armour meanwhile
  Candy.write(sheet, [], record, () => {});
  assert.deepEqual(sheet, { ...start, ac: 17 });
  const down = { ...start, hp: 0 }; Candy.write(down, list, null, () => {});
  assert.equal(down.hp, 0, "a hero at 0 stays at 0");
});
test("candy eaten before the game counted it is left alone, and Tricks wait for a later fight", () => {
  assert.deepEqual(Candy.treats({ candyLog: [eaten("Candy of Protection", "ac", 1, { onSheet: undefined })] }, "a", entryOf), []);
  assert.deepEqual(Candy.treats({ candyLog: [eaten("Candy of Protection", "ac", 1, { lost: true })] }, "a", entryOf), []);
  const table = JSON.parse(fs.readFileSync(path.join(HALLOWEEN, "candy.json"), "utf8")), row = table.tricks.find(r => r.stat === "ac");
  const c = { encounters: 1, candyLog: [] }, r = Ledger.candyRoll(c, { heroId: "a", d4: 1, d20: row.lo }, { id: "t1", at: 1, heroes: ["a"], table });
  Ledger.useCandy(c, r.id, { heroId: "a" }, { at: 2, heroes: ["a"] });
  assert.equal(Candy.tricks(c, 1, entryOf), null);
  assert.deepEqual(Candy.tricks(c, 2, entryOf), { ac: row.delta, speed: 0, attack: 0 });
  assert.equal(Candy.tricks(c, undefined, entryOf), null);
});
