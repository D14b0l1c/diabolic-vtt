// Run from repository root: node --test app/tests/monster-scaling.test.js
// The scaling engine and the spawn dice by themselves (docs/monster-scaling.md): what a profile may say, every free-rules, Christmas and Halloween
// monster through it, the original never touched, and the exact chances.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const M = require("../engine/monster-scaling.js");
const Spawn = require("../engine/encounter-spawn.js");
const Profiles = require("../engine/creature-profiles.js");
const Block = require("../engine/monster-statblock.js");
const Kinds = require("../engine/homebrew-kinds.js");
const Formula = require("../engine/formula-profile.js");
const Scaling = require("../client/scaling.js");
const Form = require("../client/scaling-form.js");
const Builder = require("../client/monster-builder.js");

const root = path.join(__dirname, "..", ".."), json = f => JSON.parse(fs.readFileSync(f, "utf8")), folder = d => fs.readdirSync(d).filter(f => f.endsWith(".json")).map(f => json(path.join(d, f)));
const srd = json(path.join(__dirname, "..", "catalogs", "srd-5.1", "monsters.json")), block = name => srd.find(m => m.name === name), creature = m => Profiles.check(Kinds.creatureOf({ name: m.name, data: m }).profile), goblin = () => creature(block("Goblin"));
const winter = folder(path.join(root, "campaigns", "winter-wonderland", "content", "monster-profiles")).map(p => Profiles.check(p)).filter(Boolean), halloween = folder(path.join(__dirname, "..", "monster-profiles"));
const scaling = (levels, more) => ({ schemaVersion: 1, enabled: true, method: "level", minimumLevel: 1, maximumLevel: 20, missingValuePolicy: "inheritBase", scalableProperties: [...M.IDS], levels, ...more });
const at = (base, s, level, more) => M.summary(M.resolve(base, { level, heroes: 4, scaling: s && M.validate(s, base).scaling, ...more }).profile, level, 4);

test("the fourteen ids, and a profile that is read back as it was written", () => {
  assert.deepEqual([...M.IDS], ["maxHp", "armorClass", "attackBonus", "damageDice", "damageModifier", "saveDc", "abilityScores", "multiattack", "specialAbilities", "spellcasting", "movementSpeed", "legendaryActions", "legendaryResistances", "regeneration"]);
  const s = scaling({ 5: { maxHp: 24, armorClass: 14, attacks: { scimitar: { attackBonus: 5, damageDice: { count: 2, sides: 6 }, damageModifier: 3 } } } }), r = M.validate(JSON.parse(JSON.stringify(s)), goblin());
  assert.deepEqual(r.findings, []); assert.deepEqual(r.scaling, s); assert.deepEqual(M.validate(r.scaling).scaling, r.scaling);
});

test("a value counts only when its property is on and it is there; zero is a value, null is the original, and a level goes on until the next", () => {
  const b = goblin(), s = scaling({ 3: { maxHp: 20, armorClass: 0 }, 7: { maxHp: 40 }, 9: { maxHp: null } });
  assert.deepEqual([1, 2, 3, 6, 7, 8, 9, 20].map(l => at(b, s, l).maxHp), [7, 7, 20, 20, 40, 40, 7, 7], "no number between two is made up");
  assert.equal(at(b, s, 5).armorClass, 0); assert.equal(at(b, { ...s, scalableProperties: ["maxHp"] }, 5).armorClass, 15);
  assert.equal(at(b, { ...s, enabled: false }, 5).maxHp, 7); assert.equal(at(b, { ...s, minimumLevel: 7 }, 1).maxHp, 40);
  assert.equal(at(b, scaling({ 1: { attacks: { scimitar: { damageModifier: 0 } } } }), 1).attacks[0].damage.replace("+0", ""), "1d6");
});

test("each of the fourteen can change", () => {
  const troll = creature(block("Troll")), dragon = creature(block("Adult Red Dragon")), breath = M.actionIds(dragon).powers.find(p => /fire breath/i.test(p.name)).id;
  const t = at(troll, scaling({ 1: { maxHp: 90, armorClass: 17, attackBonus: 9, damageDice: { count: 3, sides: 8 }, damageModifier: 6, abilityScores: { str: 20 }, multiattack: 4, movementSpeed: { walk: 0, fly: 60 }, regeneration: 15 } }), 1);
  assert.deepEqual([t.maxHp, t.armorClass, t.attackBonus, t.multiattack, t.regeneration, t.abilities.str], [90, 17, 9, 4, 15, 20]); assert.equal(t.speed, "0 ft., fly 60 ft."); assert.ok(t.attacks.every(a => a.damage.startsWith("3d8")));
  const d = at(dragon, scaling({ 1: { saveDc: 23, legendaryActions: 1, legendaryResistances: 5, specialAbilities: { [breath]: { damageDice: { count: 10, sides: 6 }, recharge: 6 } } } }), 1);
  assert.equal(d.legendaryActions, 1); assert.equal(d.legendaryResistances, 5); assert.ok(d.powers.find(p => /fire breath/i.test(p.name)).damage.startsWith("10d6")); assert.equal(d.powers.find(p => /fire breath/i.test(p.name)).saveDc, 25, "its powers keep their distance: Frightful Presence 19 to 23, the breath 21 to 25");
  const lich = creature(block("Lich")), r = M.resolve(lich, { level: 1, scaling: M.validate(scaling({ 1: { spellcasting: { saveDc: 22 } } }), lich).scaling }); assert.ok(r.changes.some(c => c.property === "spellcasting" && c.value === 22));
});

test("nothing is made up, nothing is run, and what is wrong is said by its place", () => {
  const b = goblin(), bad = (s, code, where) => { const r = M.validate(s, b); assert.equal(r.scaling, null); assert.ok(r.findings.some(f => f.code === code && f.path.startsWith(where)), JSON.stringify(r.findings)); };
  bad(scaling({ 1: { attacks: { "laser-eyes": { attackBonus: 3 } } } }), "UNKNOWN_ACTION", "/levels/1/attacks/laser-eyes"); bad(scaling({ 1: { specialAbilities: { "second-life": { uses: 1 } } } }), "UNKNOWN_ACTION", "/levels/1/specialAbilities");
  bad(scaling({ 1: { maxHp: "level * 5" } }), "BAD_VALUE", "/levels/1/maxHp"); bad(scaling({ 1: { wings: 2 } }), "UNKNOWN_PROPERTY", "/levels/1/wings"); bad(scaling({ 21: { maxHp: 2 } }), "BAD_VALUE", "/levels/21"); bad(scaling({ "1-5": { maxHp: 2 }, 4: { maxHp: 3 } }), "BAD_VALUE", "/levels/4");
  bad({ ...scaling({}), schemaVersion: 2 }, "FORMAT_UNSUPPORTED", "/schemaVersion"); bad(scaling({ 1: { damageDice: { count: 1, sides: 7 } } }), "BAD_VALUE", "/levels/1/damageDice"); bad(scaling({}, { method: "javascript" }), "BAD_VALUE", "/method");
  assert.equal(M.validate(JSON.parse('{"schemaVersion":1,"scalableProperties":[],"levels":{"1":{"__proto__":{"maxHp":3}}}}'), b).scaling, null); assert.equal({}.maxHp, undefined);
});

test("every free-rules, Christmas and Halloween monster: unscaled it is itself, a scaled one keeps its original untouched, and its recommended table fits", () => {
  const all = [...srd.map(m => creature(m)), ...winter, ...halloween.map(h => Formula.of(h))]; assert.ok(all.length > 340);
  for (const b of all) {
    const before = JSON.stringify(b);
    for (const L of [1, 5, 11, 20]) assert.deepEqual(M.summary(M.resolve(b, { level: L, heroes: 4 }).profile, L, 4), M.summary(b, L, 4), b.name + " at " + L);
    const s = M.recommend(b, { challenge: M.challengeOf(b) ?? 1 }), r = M.validate(s, b); assert.ok(r.scaling, b.name + ": " + JSON.stringify(r.findings[0]));
    for (const L of [1, 10, 20]) { const now = at(b, s, L, { difficulty: M.difficulty("hard") }); assert.ok(now.maxHp >= 1 && now.armorClass <= 40, b.name); }
    assert.equal(JSON.stringify(b), before, b.name + " was changed");
  }
});

test("a Halloween monster made into a profile has the numbers of its formula at every level", () => {
  for (const h of halloween) { const p = Formula.of(h); for (let L = 1; L <= 20; L++) { const s = Profiles.stats(p, L), f = Scaling.build(h, L); assert.deepEqual([s.hp, s.ac, s.atk, s.dc, s.attacks, s.attackList[0].expr], [f.hp, f.ac, f.atk, f.dc, f.attacks, f.dmg], h.name + " " + L); } }
});

test("difficulty changes hit points and damage alone, in the order: table, difficulty, the DM's own numbers", () => {
  const b = goblin(), s = scaling({ 1: { maxHp: 100 } }), now = (name, more) => at(b, s, 1, { difficulty: M.difficulty(name), ...more });
  assert.deepEqual(["story", "standard", "hard"].map(n => now(n).maxHp), [80, 100, 115]); assert.equal(now("hard", { override: { maxHp: 60 } }).maxHp, 60);
  for (const n of ["story", "hard"]) assert.deepEqual([now(n).armorClass, now(n).attackBonus, now(n).multiattack], [15, 4, 1]);
  assert.equal(M.difficulty("hard", { hard: { hp: 1.5 } }).hp, 1.5); assert.equal(M.PRESETS.hard.hp, 1.15);
});

test("settings of three scopes: the narrower wins, a maker's scaling counts unless scaling is off", () => {
  const read = s => M.settings({ schemaVersion: 1, ...s }, Spawn.validate).settings, own = M.validate(scaling({ 1: { maxHp: 5 } })).scaling, mine = scaling({ 1: { maxHp: 9 } }), id = "srd-5-1:monster:goblin";
  const camp = read({ mode: "custom", difficulty: "hard", monsters: { [id]: { scaling: mine } } }), game = read({ difficulty: "story" }), map = read({ mode: "off" });
  assert.equal(M.choose(M.merge(camp, game, null), id, own).difficulty.name, "story"); assert.equal(M.choose(M.merge(camp, game), id, own).scaling.levels[1].maxHp, 9);
  assert.equal(M.choose(M.merge(camp, game, map), id, own).changed, false); assert.equal(M.choose(M.merge(), id, own).scaling.levels[1].maxHp, 5); assert.equal(M.choose(M.merge(), id, null).changed, false);
  assert.equal(read({ mode: "sometimes" }), null); assert.equal(read({ monsters: { "../x": {} } }), null);
});

test("how many come: the exact chances of 1d4 a hero, halved, one a hero at most", () => {
  const rule = { schemaVersion: 1, spawn: { mode: "dice", dice: { count: 1, sides: 4 }, rollPer: "hero", divisor: 2, rounding: "floor", minimum: 1, maximum: { type: "perHero", count: 1 } } };
  const p = Spawn.preview(Spawn.validate(rule).spawn, { heroes: 4 }); assert.equal(p.average, 3.84375); assert.deepEqual(p.chances.map(([n, c]) => [n, (c * 100).toFixed(1)]), [[2, "2.0"], [3, "11.7"], [4, "86.3"]]);
  // the same dice with 1.5 monsters a hero at most, as the balance review of 2026-12-29 gives them
  const wide = { ...rule, spawn: { ...rule.spawn, maximum: { type: "perHero", count: 1.5 } } }, w = Spawn.preview(wide, { heroes: 4 }); assert.equal(w.average.toFixed(2), "4.69"); assert.deepEqual(w.chances.map(([n, c]) => [n, (c * 100).toFixed(1)]), [[2, "2.0"], [3, "11.7"], [4, "27.7"], [5, "32.8"], [6, "25.8"]]);
  assert.deepEqual([1, 2, 3, 5].map(h => Spawn.preview(Spawn.validate(wide).spawn, { heroes: h }).maximum), [2, 3, 5, 8], "a part of a monster is rounded up");
  // today's campaign rule: every die halved by itself
  const each = Spawn.validate({ schemaVersion: 1, spawn: { ...rule.spawn, divide: "each", rounding: "ceil", maximum: { type: "none" } } }).spawn; assert.deepEqual(Spawn.preview(each, { heroes: 1 }).chances, [[1, 0.5], [2, 0.5]]); assert.equal(Spawn.preview(each, { heroes: 4 }).average, 6);
  // a difficulty's limit: only where the rule has none, and never for an exact number
  const cap = (r, name) => Spawn.preview(r, { heroes: 4, most: M.difficulty(name).most }).maximum; assert.deepEqual(["story", "standard", "hard", undefined].map(n => cap(each, n)), [4, 6, 8, 8]); assert.equal(cap(rule, "hard"), 4); assert.equal(cap({ schemaVersion: 1, spawn: { mode: "fixed", count: 9, minimum: 0, maximum: { type: "none" } } }, "story"), 9);
  for (let i = 0; i < 200; i++) { const r = Spawn.roll(rule, { heroes: 4 }, n => 1 + Math.floor(Math.random() * n)); assert.ok(r.count >= 2 && r.count <= 4); assert.equal(r.rolls.length, 4); }
  const levels = Spawn.validate({ schemaVersion: 1, spawn: { mode: "dice", dice: { count: 4, sides: 6 }, maximum: { type: "fixed", count: 2, levels: { 5: 6 } } } }).spawn, six = l => Spawn.roll(levels, { heroes: 1, level: l }, n => n).count;
  assert.deepEqual([six(1), six(4), six(5), six(20)], [2, 2, 6, 6]); assert.equal(Spawn.roll(levels, { heroes: 1, level: 1, times: 4 }, n => n).count, 2, "a difficulty never goes past the limit");
  assert.equal(Spawn.validate({ schemaVersion: 1, spawn: { mode: "dice", dice: { count: 1, sides: 5 } } }).spawn, null);
});

test("scaling travels in a monster file, and a new name for an attack in the builder keeps its scaling", () => {
  const data = Block.check(block("Goblin")).data, { rows } = Builder.openWith(data), ids = Builder.withIds(rows); assert.equal(ids.actions[0].id, "scimitar");
  const base = { scaling: scaling({ 5: { attacks: { scimitar: { attackBonus: 9 } } } }) }, form = Builder.valuesOf({ data, rows: ids }); form["actions:0:name"] = "Rusty Blade";
  const made = Builder.dataFromForm(form, null, base); assert.ok(made.data, JSON.stringify(made.findings)); assert.equal(made.data.actions[0].name, "Rusty Blade");
  const file = JSON.parse(JSON.stringify(Block.pack([made.data], { id: "goblins" }))), back = Block.readFile(JSON.stringify(file)).monsters[0].data; assert.deepEqual(back.scaling, made.data.scaling);
  const p = Profiles.check(Block.compile(back).profile); assert.equal(at(p, back.scaling, 6).attacks.find(a => a.name === "Rusty Blade").attackBonus, 9);
  assert.equal(Builder.dataFromForm(form, null, { scaling: scaling({ 5: { attacks: { nothing: { attackBonus: 9 } } } }) }).data, null);
  const plain = Block.check(block("Goblin")).data; assert.equal(plain.scaling, undefined); assert.ok(plain.actions.every(a => a.id === undefined), "a monster without scaling is stored as before");
});

test("a difficulty's own numbers: percent with or without its sign, a decimal comma, and what is no number is refused, never kept as no limit", () => {
  assert.deepEqual([Form.share("130"), Form.share(" 130% "), Form.share("25"), Form.share("400")], [1.3, 1.3, 0.25, 4]);
  for (const t of ["", "abc", "24", "401", "1.3", "-50"]) assert.throws(() => Form.share(t), /25 to 400 percent/, t);
  assert.deepEqual([Form.perHero("2"), Form.perHero("1.5"), Form.perHero("2,5"), Form.perHero(""), Form.perHero("0")], [2, 1.5, 2.5, 0, 0]);
  for (const t of ["abc", "11", "0.1", "-1", "1.555"]) assert.throws(() => Form.perHero(t), /0\.25 to 10/, t);
});

test("the form reads what is typed", () => {
  assert.deepEqual([Form.parse("damageDice", "2D6"), Form.parse("maxHp", " 0 "), Form.parse("maxHp", "Original"), Form.parse("maxHp", ""), Form.parse("maxHp", "ten")], [{ count: 2, sides: 6 }, 0, null, undefined, "ten"]);
  const row = {}; Form.write(row, ["attacks", "bite", "attackBonus"], 3); assert.deepEqual(row, { attacks: { bite: { attackBonus: 3 } } }); Form.write(row, ["attacks", "bite", "attackBonus"], undefined); assert.deepEqual(row, {});
  assert.deepEqual(Form.plainLevels({ levels: { "5-9": { maxHp: 1 } } }).levels, { 5: { maxHp: 1 } });
});
