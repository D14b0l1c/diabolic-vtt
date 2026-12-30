// Run from repository root: node --test app/tests/character-builder-client.test.js
// The guided character builder's pure helpers (app/client/builder-core.js, builder-spells.js, builder-equipment.js): the
// option lists of every step, how a choice is written into the build, the spell lists and limits per class, the equipment
// toggles and the counters. Each result is checked on the sheet the engine derives from the build.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Rules = require("../engine/rules-catalog.js");
const BuildSheet = require("../engine/build-sheet.js");
const Subclasses = require("../engine/subclasses-2014.js");
const Options = require("../engine/class-options-2014.js");
const C = require("../client/builder-core.js");
const S = require("../client/builder-spells.js");
const Q = require("../client/builder-equipment.js");

const app = path.join(__dirname, "..");
const FILES = ["weapons", "armor", "gear", "tools", "packs", "mounts-vehicles", "magic-items", "spells", "feats", "conditions"];
const srd = Object.fromEntries(FILES.map(f => [f, JSON.parse(fs.readFileSync(path.join(app, "catalogs", "srd-5.1", f + ".json"), "utf8"))]));
const KINDS = ["weapon", "armor", "item", "magic-item", "spell", "feat", "race", "class", "background"];
// the context the screen builds from GET /api/rules-catalog?kind=... and the /srd files
function context(custom = []) {
  const cat = Rules.createRulesCatalog({ srd, custom }), options = Object.fromEntries(KINDS.map(k => [k, cat.list(k)]));
  const extras = BuildSheet.EXTRA_KINDS.flatMap(k => options[k].filter(o => o.source !== "srd"));
  return { catalogs: BuildSheet.catalogsFor(srd, extras), lists: options, options };
}
const ctx = context();
const derived = (b, c = ctx) => { const r = C.derive(b, c.catalogs); assert.equal(r.error, undefined); return r.derived; };
const levels = (b, classId, n) => { for (let i = 0; i < n; i++) b = C.addLevel(b, classId); return b; };
const group = (b, key, c = ctx) => C.groups(b, derived(b, c), c).find(g => g.key === key);
const choose = (b, key, values, c = ctx) => C.setChoice(b, key, values, c);
const pendingCount = d => d.pending.reduce((n, p) => n + p.count, 0);
const stepTodo = (b, c = ctx) => C.steps(b, derived(b, c), c).filter(s => !["abilities", "spells", "review", "hp", "equipment"].includes(s.id)).reduce((n, s) => n + s.todo, 0);
const ids = list => list.map(o => o.id);
// a caster of one class at a level, with its SRD subclass once that is due
function caster(classId, level, more = {}) {
  let b = levels(C.newBuild(classId), classId, level - 1);
  if (level >= Subclasses.subclassUnlocks[classId]) b = choose(b, "subclass:" + classId, [Options.srdSubclasses[classId]]);
  return { ...b, ...more };
}
const view = (b, classId, c = ctx) => S.casting(b, derived(b, c), c).find(v => v.classId === classId);
const take = (b, classId, spellId, opts, c = ctx) => S.toggleSpell(b, derived(b, c), c, classId, spellId, opts);
function takeAll(b, classId, spellIds, opts) { for (const id of spellIds) { const r = take(b, classId, id, opts); assert.equal(r.error, undefined, id); b = r.build; } return b; }

test("a new build is a level 1 hero with the standard scores placed for its class, and every step lists what is still to choose", () => {
  const b = C.newBuild("wizard"), d = derived(b);
  assert.deepEqual(b.baseAbilities, { int: 15, con: 14, dex: 13, wis: 12, cha: 10, str: 8 });
  assert.deepEqual([d.level, d.classes[0].id, d.race.id, d.background], [1, "wizard", "human", null]);
  const steps = C.steps(b, d, ctx, { spells: 9, showSpells: true });
  assert.deepEqual(steps.filter(s => s.show).map(s => [s.id, s.todo]), [["race", 1], ["class", 0], ["background", 1], ["abilities", 0], ["skills", 2], ["equipment", 0], ["spells", 9], ["review", 13]]);
  // the steps that do not apply are hidden, not empty
  assert.deepEqual(steps.filter(s => !s.show).map(s => s.id), ["options", "improvements", "hp"]);
  assert.deepEqual(C.steps(b, d, ctx).find(s => s.id === "spells").show, false);
  assert.equal(C.steps(levels(b, "wizard", 3), derived(levels(b, "wizard", 3)), ctx).filter(s => s.show).map(s => s.id).join(), "race,class,background,abilities,skills,improvements,hp,equipment,review");
});

test("every pending choice of the derived sheet is counted under exactly one step, for every class and its SRD subclass", () => {
  for (const cls of C.classOptions(C.newBuild(), derived(C.newBuild()))) for (const level of [1, 2, 3, 5, 10, 14, 20]) {
    const b = caster(cls.id, level), d = derived(b);
    assert.equal(stepTodo(b), pendingCount(d), cls.id + " " + level);
  }
  // races with choices, a multiclass bard (skill and instrument grant), a background whose skills are already taken
  for (const race of ["half-elf", "dwarf", "elf", "dragonborn", "tiefling"]) { const b = choose(C.newBuild("rogue"), "race", [race]); assert.equal(stepTodo(b), pendingCount(derived(b)), race); }
  let b = levels(C.addLevel(caster("cleric", 3), "bard"), "ranger", 1);
  b = choose(choose(b, "background", ["acolyte"]), "skills:cleric", ["Insight", "Religion"]);
  assert.equal(group(b, "background.skillReplacements").count, 2);
  assert.equal(stepTodo(b), pendingCount(derived(b)));
  b = choose(b, "background.skillReplacements", ["Stealth", "Arcana"]);
  assert.equal(stepTodo(b), pendingCount(derived(b)));
  assert.deepEqual(["Stealth", "Arcana", "Insight", "Religion"].map(s => derived(b).proficiencies.skills[s].proficient), [true, true, true, true]);
});

test("race: the SRD races with what each gives, the subrace, and the race's own choices", () => {
  const b = C.newBuild("fighter"), race = group(b, "race");
  assert.deepEqual(ids(race.options), ["dragonborn", "dwarf", "elf", "gnome", "half-elf", "half-orc", "halfling", "human", "tiefling"]);
  assert.equal(race.custom, "race");
  assert.match(race.options.find(o => o.id === "dwarf").hint, /^\+2 Constitution, \+1 Wisdom · speed 25 ft\. · medium · sees in the dark 60 ft\. · speaks Common, Dwarvish · resists poison · traits: /);
  assert.match(race.options.find(o => o.id === "human").hint, /^\+1 Strength, \+1 Dexterity, \+1 Constitution, \+1 Intelligence, \+1 Wisdom, \+1 Charisma · speed 30 ft\./);
  const html = C.groupHtml(race);
  assert.match(html, /<select data-group="race"/);
  assert.match(html, /<option value="human" selected>Human<\/option>/);
  assert.match(html, /<option value="__custom__">Add your own\.\.\.<\/option>/);
  assert.match(html, /<b>Human gives:<\/b> \+1 Strength/);
  // a race with a subrace gets it at once; its tool is a choice
  const dwarf = choose(b, "race", ["dwarf"]);
  assert.deepEqual(dwarf.race, { id: "dwarf", subraceId: "hill-dwarf" });
  assert.deepEqual(ids(group(dwarf, "subrace").options), ["hill-dwarf"]);
  assert.deepEqual([group(dwarf, "race.tool").count, ids(group(dwarf, "race.tool").options)], [1, ["smiths-tools", "brewers-supplies", "masons-tools"]]);
  const smith = choose(dwarf, "race.tool", ["smiths-tools"]), dd = derived(smith);
  assert.deepEqual([dd.speed, dd.abilities.con.score, dd.hp.max, dd.proficiencies.tools.some(t => t.id === "smiths-tools"), pendingCount(dd) < pendingCount(derived(dwarf))], [25, 16, 14, true, true]);
  // half-elf: two abilities, two skills, one language, as checklists that stop at their count
  let he = choose(b, "race", ["half-elf"]);
  const ability = group(he, "race.ability");
  assert.deepEqual([ability.count, ability.missing, ids(ability.options)], [2, 2, ["str", "dex", "con", "int", "wis"]]);
  assert.match(C.groupHtml(ability), /0 of 2 chosen/);
  he = C.toggle(he, group(he, "race.ability"), "dex", true, ctx); he = C.toggle(he, group(he, "race.ability"), "con", true, ctx);
  assert.equal(C.toggle(he, group(he, "race.ability"), "wis", true, ctx), he, "a third tick changes nothing");
  assert.match(C.groupHtml(group(he, "race.ability")), /value="wis" disabled/);
  he = choose(choose(he, "race.skill", ["Perception", "Stealth"]), "race.language", ["Giant"]);
  const hd = derived(he);
  assert.deepEqual([hd.abilities.dex.score, hd.abilities.con.score, hd.abilities.cha.score, hd.proficiencies.skills.Stealth.proficient, hd.languages], [14, 15, 12, true, ["Common", "Elvish", "Giant"]]);
  assert.equal(hd.pending.filter(p => p.source === "race").length, 0);
  // a language the hero already speaks cannot be ticked again
  assert.equal(group(he, "race.language").options.find(o => o.id === "Elvish").disabled, true);
  // high elf cantrip from the wizard list, dragonborn ancestor with its damage type; changing race forgets the old choices
  const elf = choose(b, "race", ["elf"]);
  assert.ok(ids(group(elf, "race.wizardCantrip").options).includes("fire-bolt"));
  assert.equal(group(elf, "race.wizardCantrip").options.every(o => ctx.catalogs.spells.find(s => s.id === o.id).level === 0), true);
  assert.equal(group(choose(b, "race", ["dragonborn"]), "race.ancestry").options.find(o => o.id === "red").hint, "fire breath and resistance");
  assert.equal(choose(he, "race", ["human"]).race.choices, undefined);
});

test("class and level: twelve classes with what each gives, levels up and down, a subclass when due, multiclass with a warning", () => {
  let b = C.newBuild("fighter");
  const all = C.classOptions(b, derived(b));
  assert.equal(all.length, 12);
  assert.equal(all.find(c => c.id === "fighter").hint, "d10 hit die · good saves: Strength and Constitution · armor: light, medium, heavy, shields · 2 skills · no spells");
  assert.match(all.find(c => c.id === "wizard").hint, /d6 hit die .* casts spells with Intelligence/);
  // the first pick can be changed; the standard scores follow while they are still as placed
  const wiz = C.changeClass(b, "fighter", "wizard");
  assert.deepEqual([wiz.advancement, wiz.baseAbilities.int], [[{ classId: "wizard" }], 15]);
  // no subclass list before its level; at level 3 the SRD one, plus "Add your own"
  assert.equal(group(levels(b, "fighter", 1), "subclass:fighter"), undefined);
  b = levels(b, "fighter", 2);
  const sub = group(b, "subclass:fighter");
  assert.deepEqual([ids(sub.options), sub.custom, sub.preset, sub.missing], [["champion"], "class", { subclassOf: "fighter" }, 1]);
  assert.match(sub.options[0].hint, /level 3: Improved Critical/);
  b = choose(b, "subclass:fighter", ["champion"]);
  assert.equal(derived(b).classes[0].subclassName, "Champion");
  assert.equal(derived(b).criticalRange, 19);
  // multiclass: the prerequisite is a warning, never a block
  const d = derived(b), wizard = C.classOptions(b, d).find(c => c.id === "wizard"), rogue = C.classOptions(b, d).find(c => c.id === "rogue");
  assert.match(wizard.warning, /^The multiclass rules ask for Intelligence 13 \(Wizard\)\. Check with your DM first\.$/);
  assert.equal(rogue.warning, ""); // Dexterity 13 and Strength 15: both classes are satisfied
  assert.deepEqual([C.multiclassNeeds("fighter"), C.multiclassNeeds("paladin"), C.multiclassNeeds("monk")], [[["str"], ["dex"]], [["str", "cha"]], [["dex", "wis"]]]);
  const multi = C.addLevel(b, "wizard"), md = derived(multi);
  assert.deepEqual(md.classes.map(c => [c.id, c.level]), [["fighter", 3], ["wizard", 1]]);
  assert.ok(md.warnings.some(w => w.code === "multiclass-prerequisite"));
  assert.deepEqual(C.steps(multi, md, ctx).find(s => s.id === "class").warnings, ["Multiclass prerequisite not met for Wizard"]);
  assert.deepEqual(C.classRows(multi, md).map(r => [r.classId, r.level, r.first, r.subclassName]), [["fighter", 3, true, "Champion"], ["wizard", 1, false, null]]);
  // taking the levels away again takes the class, its subclass and its picks with it
  let back = choose(multi, "skills:wizard", []);
  back = C.removeLevel(back, "wizard");
  assert.deepEqual(back.advancement.length, 3);
  const noFighter = C.removeLevel(C.removeLevel(C.removeLevel(C.addLevel(b, "wizard"), "fighter"), "fighter"), "fighter");
  assert.deepEqual([noFighter.advancement, noFighter.subclasses], [[{ classId: "wizard" }], {}]);
  assert.throws(() => C.removeLevel(noFighter, "wizard"), /at least one level/);
  assert.throws(() => C.addLevel(levels(C.newBuild(), "fighter", 19), "fighter"), /stops at level 20/);
});

test("background, skills, tools, languages and class options are lists with the right size and the right entries", () => {
  let b = choose(C.newBuild("bard"), "background", ["acolyte"]);
  assert.deepEqual(ids(group(b, "background").options), ["acolyte"]);
  assert.equal(group(b, "background").options[0].hint, "skills: Insight, Religion · 2 languages of your choice · feature: Shelter of the Faithful");
  assert.deepEqual([group(b, "background.languages").count, group(b, "background.languages").options.length], [2, 16]);
  const skills = group(b, "skills:bard"), tools = group(b, "tools:bard");
  assert.deepEqual([skills.count, skills.options.length, tools.count, tools.label], [3, 18, 3, "Bard musical instruments"]);
  assert.ok(tools.options.every(o => o.hint === "Musical instrument") && tools.options.length === 10);
  // a skill the hero already has from the background cannot be picked again
  assert.deepEqual(skills.options.filter(o => o.disabled).map(o => o.id), ["Insight", "Religion"]);
  assert.match(C.groupHtml(skills), /value="Insight" disabled><span><b>Insight<\/b><small>you already have this skill<\/small>/);
  b = choose(choose(b, "skills:bard", ["Stealth", "Persuasion", "Performance"]), "tools:bard", ["lute", "flute", "drum"]);
  assert.deepEqual(group(b, "skills:bard").missing, 0);
  // a monk picks one artisan's tool or instrument; a fighter's skill list is its own eight
  assert.equal(group(C.newBuild("monk"), "tools:monk").options.length, 27);
  assert.deepEqual(ids(group(C.newBuild("fighter"), "skills:fighter").options), ["Acrobatics", "Animal Handling", "Athletics", "History", "Insight", "Intimidation", "Perception", "Survival"]);
  // class options: fighting styles by class, expertise from the skills trained, invocations with their prerequisites
  assert.deepEqual(ids(group(C.newBuild("fighter"), "option:fighter:fighting-style").options), ["archery", "defense", "dueling", "great-weapon-fighting", "protection", "two-weapon-fighting"]);
  assert.deepEqual(ids(group(caster("paladin", 2), "option:paladin:fighting-style").options), ["defense", "dueling", "great-weapon-fighting", "protection"]);
  assert.equal(group(C.newBuild("fighter"), "option:fighter:fighting-style").options[1].hint, "+1 Armor Class while you wear armor");
  b = levels(b, "bard", 2);
  assert.deepEqual(ids(group(b, "option:bard:expertise").options), ["Insight", "Performance", "Persuasion", "Religion", "Stealth"]);
  b = choose(b, "option:bard:expertise", ["Stealth", "Persuasion"]);
  assert.equal(derived(b).proficiencies.skills.Stealth.expertise, true);
  let lock = caster("warlock", 5);
  const inv = group(lock, "option:warlock:eldritch-invocation");
  assert.deepEqual([inv.count, inv.options.length], [3, 32]);
  assert.deepEqual([inv.options.find(o => o.id === "agonizing-blast").disabled, inv.options.find(o => o.id === "agonizing-blast").why], [true, "needs the Eldritch Blast cantrip"]);
  assert.equal(inv.options.find(o => o.id === "thirsting-blade").why, "needs warlock level 5 and Pact of the Blade");
  assert.equal(inv.options.find(o => o.id === "armor-of-shadows").hint, "lets you cast Mage Armor");
  lock = choose(takeAll(lock, "warlock", ["eldritch-blast"]), "option:warlock:pact-boon", ["blade"]);
  const open = group(lock, "option:warlock:eldritch-invocation");
  assert.deepEqual([open.options.find(o => o.id === "agonizing-blast").disabled, open.options.find(o => o.id === "thirsting-blade").disabled, open.options.find(o => o.id === "lifedrinker").disabled], [false, false, true]);
  // a fighter/paladin cannot take the same style twice
  const fp = choose(levels(C.addLevel(C.newBuild("fighter"), "paladin"), "paladin", 1), "option:fighter:fighting-style", ["defense"]);
  assert.equal(group(fp, "option:paladin:fighting-style").options.find(o => o.id === "defense").why, "another of your classes already has this style");
  // sorcerer: metamagic costs, the dragon ancestor
  assert.equal(group(caster("sorcerer", 3), "option:sorcerer:metamagic").options.find(o => o.id === "quickened-spell").hint, "costs 2 sorcery points");
  assert.equal(group(caster("sorcerer", 1), "option:sorcerer:dragon-ancestor").options.length, 10);
  assert.throws(() => choose(b, "nonsense", ["x"]), /Unknown choice/);
});

test("ability scores: standard set swaps, point buy never overspends, typed scores are taken as typed", () => {
  let b = C.newBuild("fighter");
  assert.deepEqual(C.abilityIssues(b), []);
  b = C.setAbility(b, "dex", 15); // Strength had 15: the two swap
  assert.deepEqual([b.baseAbilities.dex, b.baseAbilities.str, C.abilityIssues(b)], [15, 13, []]);
  assert.equal(C.setAbility(b, "dex", 16).baseAbilities.dex, 15, "16 is not in the standard set");
  b = C.setAbilityMethod(b, "point-buy");
  assert.deepEqual([C.pointCost(b.baseAbilities), C.abilityIssues(b)], [27, []]);
  assert.equal(C.setAbility(b, "wis", 13).baseAbilities.wis, 12, "no points left");
  b = C.setAbility(C.setAbility(b, "dex", 8), "wis", 15);
  assert.deepEqual([b.baseAbilities.wis, C.pointCost(b.baseAbilities)], [15, 23]);
  b = C.setAbilityMethod(b, "manual");
  b = C.setAbility(C.setAbility(b, "str", 18), "cha", 3);
  assert.deepEqual([b.baseAbilities.str, b.baseAbilities.cha, C.abilityIssues(b), C.setAbility(b, "str", 40).baseAbilities.str], [18, 3, [], 20]);
  assert.deepEqual(C.abilityIssues({ ...b, abilityMethod: "standard" }), ["Use each of 15, 14, 13, 12, 10 and 8 once."]);
  assert.deepEqual(C.setAbilityMethod(b, "standard").baseAbilities, C.suggestAbilities("fighter"));
  const rows = C.abilityRows(choose(C.newBuild("fighter"), "race", ["half-orc"]), derived(choose(C.newBuild("fighter"), "race", ["half-orc"])));
  assert.deepEqual(rows[0], { key: "str", name: "Strength", base: 15, bonus: 2, score: 17, mod: 3 });
});

test("ability score improvements or feats at the right levels, and hit points per level", () => {
  let b = levels(C.newBuild("fighter"), "fighter", 5); // fighter 6: improvements at 4 and 6
  assert.deepEqual(C.improvementSlots(b).map(s => [s.index, s.classLevel, s.done]), [[3, 4, false], [5, 6, false]]);
  assert.equal(C.steps(b, derived(b), ctx).find(s => s.id === "improvements").todo, 2);
  b = C.setImprovement(b, 3, { asi: { str: 1 } });
  assert.deepEqual([C.improvementSlots(b)[0].done, C.steps(b, derived(b), ctx).find(s => s.id === "improvements").warnings.length], [false, 1]);
  b = C.setImprovement(b, 3, { asi: { str: 1, con: 1 } });
  b = C.setImprovement(b, 5, { feat: "grappler" });
  const d = derived(b);
  assert.deepEqual([d.abilities.str.score, d.abilities.con.score, d.features.some(f => f.id === "grappler"), C.steps(b, d, ctx).find(s => s.id === "improvements").todo], [17, 16, true, 0]);
  assert.deepEqual(C.featOptions(ctx).map(f => [f.id, f.source]), [["grappler", "srd"]]);
  assert.match(C.featOptions(ctx)[0].hint, /^needs Strength 13 or higher/);
  assert.equal(C.setImprovement(b, 5, null).advancement[5].feat, undefined);
  // a rogue improves at 10 too; a multiclass counts class levels, not character levels
  assert.deepEqual(C.improvementSlots(levels(C.newBuild("rogue"), "rogue", 9)).map(s => s.classLevel), [4, 8, 10]);
  assert.deepEqual(C.improvementSlots(levels(levels(C.newBuild("rogue"), "rogue", 2), "wizard", 3)).length, 0);
  // hit points: full die at level 1, then the average unless a roll is typed in; a roll stays within the die
  const rows = C.hpRows(b, d);
  assert.deepEqual([rows[0].fixed, rows[0].roll, rows[1].average, rows[1].roll, d.hp.max], [true, 10, 6, null, 10 + 5 * 6 + 6 * 3]);
  b = C.setHpRoll(C.setHpRoll(b, 1, 10), 2, 99);
  assert.deepEqual([b.advancement[1].hpRoll, b.advancement[2].hpRoll, derived(b).hp.max], [10, 10, 58 + 4 + 4]);
  assert.deepEqual([C.setHpRoll(b, 1, "").advancement[1].hpRoll, C.setHpRoll(b, 0, 3).advancement[0].hpRoll], [undefined, undefined]);
  // an override is kept apart from the choices and can be taken away
  const over = C.setOverride(b, "ac", "17");
  assert.deepEqual([over.overrides, derived(over).ac.value, C.setOverride(over, "ac", "").overrides], [{ ac: 17 }, 17, undefined]);
});

test("\"Add your own\": a filled form becomes a custom entry the rules catalog accepts, and selecting it fills the sheet", () => {
  const custom = [], ANN = { who: "Ann", dm: false };
  const add = (kind, values, preset) => { const e = Rules.customAdd(custom, C.customEntry(kind, values, preset), ANN); return "custom:" + kind + ":" + e.id; };
  for (const kind of ["race", "class", "background", "feat", "spell", "weapon", "armor", "item", "magic-item"]) {
    const fields = C.formFields(kind);
    assert.deepEqual([fields[0].key, fields[0].type], ["name", "text"], kind);
    assert.ok(fields.every(f => f.label && ["text", "area", "number", "select", "check", "list", "lines"].includes(f.type)), kind);
  }
  const raceId = add("race", { name: "Scarecrow", text: "Straw and spite.", size: "medium", speed: "35", darkvision: "60", "abilityBonus.dex": "2", "abilityBonus.wis": "1", "abilityBonus.str": "", languages: "Common, Sylvan", skills: "Stealth", traits: "Stuffed, Unsleeping" });
  const subId = add("class", { name: "Path of the Lantern", featuresByLevel: "3: Lantern Light\n6. Guiding Flame\nnot a feature line" }, { subclassOf: "fighter" });
  const bgId = add("background", { name: "Gravedigger", "skills.0": "Athletics", "skills.1": "Religion", languageChoices: "1", feature: "Quiet Company" });
  const featId = add("feat", { name: "Hardy", text: "Tougher than most.", "abilityBonus.con": "1", hpPerLevel: "2", initiativeBonus: "1" });
  const spellId = add("spell", { name: "Pumpkin Bolt", level: "0", school: "evocation", range: "60 feet", damage: "1d8", damageType: "fire", attack: "ranged", ritual: false, concentration: false }, { classes: ["wizard"] });
  const weaponId = add("weapon", { name: "Moon Blade", category: "martial", weaponKind: "melee", damage: "1d10", damageType: "radiant", properties: "finesse, light", attackBonus: "1", damageBonus: "1" });
  const armorId = add("armor", { name: "Pumpkin Shell", category: "medium", baseAc: "14", dex: "max2", stealthDisadvantage: true });
  const ringId = add("magic-item", { name: "Ring of Warding", attunement: true, acBonus: "1", saveBonus: "1" });
  assert.deepEqual(custom.find(e => e.kind === "race").abilityBonus, { dex: 2, wis: 1 });
  assert.deepEqual(custom.find(e => e.kind === "class").featuresByLevel, [{ level: 3, name: "Lantern Light" }, { level: 6, name: "Guiding Flame" }]);
  assert.deepEqual([custom.find(e => e.kind === "background").toolChoices, custom.find(e => e.kind === "background").languageChoices], [1, 1]);
  const c = context(custom);
  // the lists now offer them, marked as the table's own
  let b = levels(C.newBuild("fighter"), "fighter", 3);
  assert.equal(group(b, "race", c).options.find(o => o.id === raceId).source, "custom");
  assert.match(group(b, "race", c).options.find(o => o.id === raceId).hint, /^\+2 Dexterity, \+1 Wisdom · speed 35 ft\. · medium · sees in the dark 60 ft\. · speaks Common, Sylvan · traits: Stuffed, Unsleeping$/);
  assert.match(C.groupHtml(group(b, "race", c)), />Scarecrow \(your table\)<\/option>/);
  assert.deepEqual(ids(group(b, "subclass:fighter", c).options), ["champion", subId]);
  assert.equal(group(levels(C.newBuild("rogue"), "rogue", 3), "subclass:rogue", c).options.length, 1, "a fighter subclass is not offered to a rogue");
  assert.deepEqual(ids(group(b, "background", c).options), ["acolyte", bgId]);
  assert.equal(group(b, "background", c).options[1].hint, "skills: Athletics, Religion · 1 language of your choice · 1 tool of your choice · feature: Quiet Company");
  // selecting each one
  b = choose(choose(choose(b, "race", [raceId], c), "subclass:fighter", [subId], c), "background", [bgId], c);
  b = C.setImprovement(b, 3, { feat: featId });
  b = Q.addItem(Q.addItem(Q.addItem(b, c.options.weapon.find(o => o.id === weaponId), c), c.options.armor.find(o => o.id === armorId), c), c.options["magic-item"].find(o => o.id === ringId), c);
  b = Q.setItem(b, 2, { attuned: true }, c).build;
  const d = derived(b, c);
  assert.deepEqual([d.race.name, d.speed, d.senses.darkvision, d.abilities.dex.score, d.languages.slice(0, 2), d.proficiencies.skills.Stealth.proficient], ["Scarecrow", 35, 60, 15, ["Common", "Sylvan"], true]);
  assert.deepEqual([d.classes[0].subclassName, d.features.filter(f => f.source === "subclass:fighter:" + C.localId(subId)).map(f => f.name)], ["Path of the Lantern", ["Lantern Light"]]);
  assert.deepEqual([d.background.name, d.proficiencies.skills.Religion.proficient, d.features.some(f => f.name === "Quiet Company")], ["Gravedigger", true, true]);
  assert.deepEqual([d.abilities.con.score, d.hp.max, d.initiative], [15, 10 + 3 * 6 + 4 * 2 + 4 * 2, 3]); // Hardy: +1 Constitution, +2 hit points a level, +1 initiative
  assert.deepEqual(d.attacks[0], { name: "Moon Blade", itemId: weaponId, kind: "weapon", ability: "str", proficient: true, toHit: 2 + 2 + 1, damage: "1d10+3", damageType: "radiant", properties: ["finesse", "light"], range: "5 ft.", notes: [] });
  assert.deepEqual([d.ac.value, d.proficiencies.saves.dex.bonus], [14 + 2 + 1, 2 + 1]);
  assert.deepEqual(BuildSheet.cleanBuild(b).race.custom.bonuses, { dex: 2, wis: 1 });
  // the custom cantrip is on the wizard's list and gives an attack line
  const wiz = takeAll(caster("wizard", 5), "wizard", [spellId]);
  assert.equal(S.casting(wiz, derived(wiz, c), c)[0].list.find(s => s.id === spellId).offList, false);
  assert.deepEqual(derived(wiz, c).attacks.find(a => a.spellId === spellId).damage, "2d8");
  function takeAll(build, classId, list) { for (const id of list) { const r = S.toggleSpell(build, derived(build, c), c, classId, id); assert.equal(r.error, undefined); build = r.build; } return build; }
});

test("spells: a wizard picks cantrips and spellbook spells from the wizard list only, up to the level it can cast, and readies a limited number", () => {
  let b = caster("wizard", 5);
  let v = view(b, "wizard");
  assert.deepEqual([v.mode, v.maxSpellLevel, v.cantrips, v.spells, v.book, v.saveDc, v.attackBonus], ["spellbook", 3, { have: 0, max: 4 }, { have: 0, max: 8, label: "spells prepared" }, { have: 0, min: 14 }, 14, 6]);
  assert.ok(v.list.every(s => s.level <= 3 && ctx.catalogs.spells.find(x => x.id === s.id).classes.includes("wizard")));
  assert.deepEqual([v.list.some(s => s.id === "fireball"), v.list.some(s => s.id === "polymorph"), v.list.some(s => s.id === "cure-wounds")], [true, false, false]);
  assert.equal(S.status(b, derived(b), ctx).todo, 4 + 8 + 14);
  b = takeAll(b, "wizard", ["fire-bolt", "light", "mage-hand", "prestidigitation"]);
  assert.deepEqual(take(b, "wizard", "ray-of-frost"), { build: b, error: "You know 4 cantrips as a level 5 Wizard. Take one off first." });
  assert.deepEqual(take(b, "wizard", "polymorph").error, "A level 5 Wizard casts spells up to 3rd level.");
  assert.deepEqual(take(b, "wizard", "cure-wounds").error, "Cure Wounds is not on the Wizard spell list.");
  assert.deepEqual(take(b, "wizard", "no-such-spell").error, "That spell is not in the lists.");
  const book = ["magic-missile", "shield", "mage-armor", "sleep", "detect-magic", "burning-hands", "misty-step", "fireball", "counterspell"];
  b = takeAll(b, "wizard", book);
  v = view(b, "wizard");
  assert.deepEqual([v.cantrips.have, v.book.have, v.spells.have], [4, 9, 0], "written in the book, none readied yet");
  for (const id of book.slice(0, 8)) b = take(b, "wizard", id, { prepare: true }).build;
  assert.equal(view(b, "wizard").spells.have, 8);
  assert.equal(take(b, "wizard", "counterspell", { prepare: true }).error, "You have 8 spells prepared as a level 5 Wizard. Take one off first.");
  b = take(b, "wizard", "sleep", { prepare: true }).build; // not ready today any more
  b = take(b, "wizard", "counterspell", { prepare: true }).build;
  const d = derived(b);
  assert.deepEqual(d.warnings.filter(w => /spell|cantrip/.test(w.code)), []);
  assert.deepEqual([d.spells.find(s => s.id === "sleep").prepared, d.spells.find(s => s.id === "counterspell").prepared, d.spellcasting.slots], [false, true, [4, 3, 2]]);
  // unticking removes it from the book
  assert.equal(view(take(b, "wizard", "fireball").build, "wizard").book.have, 8);
  const html = S.castingHtml(view(b, "wizard"), {}, ctx);
  assert.match(html, /4 of 4 cantrips/); assert.match(html, /8 of 8 spells prepared/); assert.match(html, /9 in your spellbook \(your level gives 14\)/);
  assert.match(html, /data-spell="ray-of-frost" data-class="wizard" disabled/);
  assert.match(html, /data-ready="sleep" data-class="wizard" disabled/);
  assert.match(html, /Add your own spell\.\.\./);
  assert.equal(S.castingHtml(view(b, "wizard"), { filter: "fire" }, ctx).match(/data-spell="/g).length, 2);
});

test("spells: a cleric prepares from the whole cleric list, and its domain spells are always ready and never use a pick", () => {
  let b = caster("cleric", 5); // Life Domain; Wisdom 15 + 1 (human)
  let v = view(b, "cleric");
  assert.deepEqual([v.mode, v.maxSpellLevel, v.cantrips.max, v.spells, v.book], ["prepared", 3, 4, { have: 0, max: 8, label: "spells prepared" }, null]);
  assert.deepEqual(v.always.map(s => s.id).sort(), ["beacon-of-hope", "bless", "cure-wounds", "lesser-restoration", "revivify", "spiritual-weapon"]);
  assert.ok(v.always.every(s => !v.list.some(x => x.id === s.id)), "domain spells are not offered a second time");
  assert.equal(take(b, "cleric", "bless").error, "Bless is always prepared for you. It does not use up a pick.");
  const eight = ["guiding-bolt", "healing-word", "shield-of-faith", "sanctuary", "aid", "hold-person", "dispel-magic", "spirit-guardians"];
  b = takeAll(b, "cleric", eight);
  assert.ok(b.spells.every(s => s.prepared === true && s.classId === "cleric"));
  assert.equal(take(b, "cleric", "command").error, "You have 8 spells prepared as a level 5 Cleric. Take one off first.");
  b = takeAll(b, "cleric", ["sacred-flame", "guidance", "light", "thaumaturgy"]);
  const d = derived(b);
  assert.deepEqual([S.status(b, d, ctx).todo, d.warnings.filter(w => /spell|cantrip/.test(w.code)).length, d.spells.filter(s => s.alwaysPrepared).length, d.spells.filter(s => s.prepared && s.level > 0).length], [0, 0, 6, 14]);
  assert.match(S.castingHtml(view(b, "cleric"), {}, ctx), /Always ready <small>these never use up a pick<\/small>/);
  // before the domain gives a spell level, its spells are not there: a level 1 cleric has two
  assert.deepEqual(view(caster("cleric", 1), "cleric").always.map(s => s.id).sort(), ["bless", "cure-wounds"]);
  // a better Wisdom raises the limit at once
  assert.equal(view({ ...b, baseAbilities: { ...b.baseAbilities, wis: 20 } }, "cleric").spells.max, 10);
});

test("spells: a warlock knows a fixed number, casts with pact slots, and its patron adds to the list it picks from", () => {
  let b = caster("warlock", 5); // The Fiend
  let v = view(b, "warlock");
  assert.deepEqual([v.mode, v.maxSpellLevel, v.cantrips.max, v.spells, v.always], ["known", 3, 3, { have: 0, max: 6, label: "spells known" }, []]);
  const fiend = ["burning-hands", "command", "blindness-deafness", "scorching-ray", "fireball", "stinking-cloud"];
  assert.deepEqual(fiend.map(id => { const s = v.list.find(x => x.id === id); return !!s && !s.offList; }), [true, true, true, true, true, true]);
  assert.equal(v.list.some(s => s.id === "fire-shield"), false, "a 4th level patron spell waits for 4th level slots");
  b = takeAll(b, "warlock", ["eldritch-blast", "hellish-rebuke", "fireball", "burning-hands", "hold-person", "counterspell", "command"]);
  assert.equal(take(b, "warlock", "misty-step").error, "You have 6 spells known as a level 5 Warlock. Take one off first.");
  let d = derived(b);
  assert.deepEqual([d.spellcasting.slots, d.spellcasting.pact, d.warnings.filter(w => /spell/.test(w.code))], [[], { count: 2, slotLevel: 3, recovery: "short-or-long-rest" }, []]);
  assert.ok(d.spells.filter(s => s.classId === "warlock" && s.level > 0).every(s => s.prepared), "known spells are always ready");
  // Pact of the Tome: three cantrips from any list, outside the cantrips known
  b = choose(b, "option:warlock:pact-boon", ["tome"]);
  const tome = view(b, "warlock").bonus.find(g => g.key === "pact-of-the-tome");
  assert.deepEqual([tome.count, tome.options.every(s => s.level === 0), tome.options.some(s => s.id === "sacred-flame")], [3, true, true]);
  for (const id of ["sacred-flame", "guidance", "fire-bolt"]) b = S.toggleBonus(b, derived(b), ctx, "warlock", "pact-of-the-tome", id).build;
  assert.equal(S.toggleBonus(b, derived(b), ctx, "warlock", "pact-of-the-tome", "light").error, "Pact of the Tome cantrips: 3 at most. Take one off first.");
  d = derived(b);
  assert.deepEqual([view(b, "warlock").cantrips.have, d.spells.filter(s => s.source === "pact-of-the-tome").length, d.warnings.filter(w => /cantrip/.test(w.code)).length], [1, 3, 0]);
  // Mystic Arcanum at level 11: one 6th level warlock spell, apart from the spells known
  let high = caster("warlock", 11);
  const arcanum = view(high, "warlock").bonus.find(g => g.key === "arcanum-6");
  assert.deepEqual([view(high, "warlock").maxSpellLevel, arcanum.count, arcanum.options.every(s => s.level === 6)], [5, 1, true]);
  high = S.toggleBonus(high, derived(high), ctx, "warlock", "arcanum-6", "true-seeing").build;
  high = S.toggleBonus(high, derived(high), ctx, "warlock", "arcanum-6", "circle-of-death").build; // changing it replaces it
  const hd = derived(high);
  assert.deepEqual([view(high, "warlock").bonus[0].chosen, view(high, "warlock").spells.have, hd.spells.find(s => s.id === "circle-of-death").uses, hd.warnings.length], [["circle-of-death"], 0, { max: 1, recharge: "long-rest" }, 0]);
});

test("spells: a bard knows spells, and Magical Secrets opens other lists for a counted number of them", () => {
  let b = caster("bard", 10); // College of Lore
  let v = view(b, "bard");
  assert.deepEqual([v.mode, v.maxSpellLevel, v.cantrips.max, v.spells.max, v.secrets, v.bonus.map(g => [g.key, g.count])], ["known", 5, 4, 14, { have: 0, max: 2 }, [["additional-magical-secrets", 2]]]);
  assert.equal(take(b, "bard", "fireball").error, "Fireball is not on the Bard spell list.");
  b = takeAll(b, "bard", ["fireball", "counterspell"], { anyList: true });
  assert.deepEqual([view(b, "bard").secrets, view(b, "bard").spells.have, b.spells[0]], [{ have: 2, max: 2 }, 2, { id: "fireball", classId: "bard", anyList: true }]);
  assert.equal(take(b, "bard", "haste", { anyList: true }).error, "Magical Secrets gives you 2 spells from other lists, and you have chosen them.");
  assert.ok(S.otherSpells(view(b, "bard"), ctx).some(s => s.id === "haste") && !S.otherSpells(view(b, "bard"), ctx).some(s => s.id === "vicious-mockery" || s.level > 5));
  // Additional Magical Secrets (Lore, level 6) do not count against spells known
  b = S.toggleBonus(b, derived(b), ctx, "bard", "additional-magical-secrets", "shield").build;
  const d = derived(b);
  assert.deepEqual([view(b, "bard").spells.have, d.spells.find(s => s.id === "shield").source, d.warnings.filter(w => /spell/.test(w.code)).length], [2, "additional-magical-secrets", 0]);
  assert.match(S.castingHtml(view(b, "bard"), { any: true }, ctx), /2 of 2 from other lists \(Magical Secrets\)/);
  // a level 3 bard has no Magical Secrets yet
  assert.deepEqual([view(caster("bard", 3), "bard").secrets.max, view(caster("bard", 3), "bard").spells.max, view(caster("bard", 3), "bard").maxSpellLevel], [0, 6, 2]);
});

test("spells: a paladin has no cantrips, prepares half its level plus Charisma, and its oath spells are always ready", () => {
  assert.equal(view(caster("paladin", 1), "paladin"), undefined, "no spellcasting before level 2");
  assert.equal(S.status(caster("paladin", 1), derived(caster("paladin", 1)), ctx).show, false);
  let b = caster("paladin", 5); // Oath of Devotion; Charisma 14 + 1 (human)
  const v = view(b, "paladin");
  assert.deepEqual([v.mode, v.maxSpellLevel, v.cantrips, v.spells], ["prepared", 2, { have: 0, max: 0 }, { have: 0, max: 4, label: "spells prepared" }]);
  assert.deepEqual(v.always.map(s => s.id).sort(), ["lesser-restoration", "protection-from-evil-and-good", "sanctuary", "zone-of-truth"]);
  assert.equal(v.list.some(s => s.level === 0), false);
  b = takeAll(b, "paladin", ["bless", "cure-wounds", "shield-of-faith", "aid"]);
  assert.equal(take(b, "paladin", "command").error, "You have 4 spells prepared as a level 5 Paladin. Take one off first.");
  assert.deepEqual([derived(b).spellcasting.slots, S.status(b, derived(b), ctx).todo], [[4, 2], 0]);
  // a ranger knows spells and has no cantrips either
  const r = view(caster("ranger", 5), "ranger");
  assert.deepEqual([r.mode, r.cantrips.max, r.spells.max, r.maxSpellLevel], ["known", 0, 4, 2]);
});

test("spells, multiclass: each class picks from its own list at its own level, and the slots are shared", () => {
  // fighter 3 / wizard 2: one spellcasting class, so the wizard's own table
  let fw = levels(levels(C.newBuild("fighter"), "fighter", 2), "wizard", 2);
  fw = { ...fw, baseAbilities: { str: 15, dex: 10, con: 13, int: 14, wis: 12, cha: 8 } };
  const s = S.status(fw, derived(fw), ctx);
  assert.deepEqual(s.views.map(v => [v.classId, v.level, v.maxSpellLevel, v.cantrips.max, v.spells.max, v.book.min]), [["wizard", 2, 1, 3, 4, 8]]); // Intelligence 15: +2, plus wizard level 2
  assert.deepEqual([derived(fw).spellcasting.slots, derived(fw).spellcasting.table, s.show], [[3], "class", true]);
  assert.equal(take(fw, "wizard", "misty-step").error, "A level 2 Wizard casts spells up to 1st level.");
  assert.equal(take(fw, "fighter", "shield").error, "That class does not cast spells yet.");
  // cleric 3 / wizard 2: slots of a level 5 caster, but neither class picks a 3rd level spell
  let cw = levels(caster("cleric", 3), "wizard", 2);
  const d = derived(cw), views = S.casting(cw, d, ctx);
  assert.deepEqual([d.spellcasting.table, d.spellcasting.casterLevel, d.spellcasting.slots], ["multiclass", 5, [4, 3, 2]]);
  assert.deepEqual(views.map(v => [v.classId, v.maxSpellLevel, v.ability]), [["cleric", 2, "wis"], ["wizard", 1, "int"]]);
  assert.equal(take(cw, "cleric", "spirit-guardians").error, "A level 3 Cleric casts spells up to 2nd level.");
  // the same spell can be taken by both classes, each with its own ability
  cw = takeAll(cw, "cleric", ["detect-magic"]); cw = takeAll(cw, "wizard", ["detect-magic", "magic-missile"]);
  assert.deepEqual(derived(cw).spells.filter(x => x.id === "detect-magic").map(x => [x.classId, x.ability]), [["cleric", "wis"], ["wizard", "int"]]);
  assert.deepEqual(views.map(v => v.list.some(x => x.id === "cure-wounds" && v.classId === "wizard")), [false, false]);
  // a warlock's pact slots stay apart from the shared slots
  const sw = levels(caster("sorcerer", 3), "warlock", 2), sd = derived(sw);
  assert.deepEqual([sd.spellcasting.slots, sd.spellcasting.pact.count, sd.spellcasting.pact.slotLevel], [[4, 2], 2, 1]);
  assert.deepEqual(BuildSheet.trackers(sd).filter(t => t.group !== "feature").map(t => [t.key, t.max]), [["slot:1", 4], ["slot:2", 2], ["pact", 2]]);
});

test("the SRD has no third-caster subclass: none of its fighter or rogue subclasses casts spells", () => {
  const cat = Subclasses.createCatalog();
  for (const cls of ["fighter", "rogue"]) assert.deepEqual(cat.list(cls).map(s => [s.id, s.casting]), [[Options.srdSubclasses[cls], null]]);
  const rogue = caster("rogue", 5), fighter = caster("fighter", 5);
  assert.deepEqual([S.status(rogue, derived(rogue), ctx).show, S.status(fighter, derived(fighter), ctx).show, derived(fighter).spellcasting.slots], [false, false, []]);
});

test("counters: spell slots and limited-use features count down, stay in range and come back on the right rest", () => {
  const b = takeAll(levels(caster("cleric", 5), "warlock", 2), "cleric", ["guidance"]), d = derived(b);
  let play = { used: {} };
  const list = S.counters(d, play);
  assert.deepEqual(list.filter(t => t.group === "slot" || t.group === "pact").map(t => [t.key, t.max, t.recharge]), [["slot:1", 4, "long-rest"], ["slot:2", 3, "long-rest"], ["slot:3", 2, "long-rest"], ["pact", 2, "short-or-long-rest"]]);
  assert.deepEqual(list.find(t => t.key === "f:class:cleric:channel-divinity"), { key: "f:class:cleric:channel-divinity", name: "Channel Divinity", max: 1, recharge: "short-or-long-rest", unit: "", group: "feature", used: 0 });
  for (let i = 0; i < 4; i++) play = S.useCounter(play, d, "slot:3", 1);
  play = S.useCounter(S.useCounter(S.useCounter(play, d, "pact", 1), d, "slot:1", 1), d, "f:class:cleric:channel-divinity", 1);
  assert.deepEqual(play, { used: { "slot:3": 2, pact: 1, "slot:1": 1, "f:class:cleric:channel-divinity": 1 } });
  assert.deepEqual(S.useCounter(play, d, "slot:1", -5).used["slot:1"], undefined);
  assert.deepEqual(S.useCounter(play, d, "no-such", 1), play);
  const html = S.countersHtml(d, play);
  assert.match(html, /<h4>Spell slots<\/h4>/); assert.match(html, /0 of 2 left/); assert.match(html, /data-trk-use="slot:3" disabled/); assert.match(html, /data-trk-rest="long"/);
  assert.deepEqual(S.rest(play, d, "short"), { used: { "slot:3": 2, "slot:1": 1 } });
  assert.deepEqual(S.rest(play, d, "long"), { used: {} });
  assert.equal(S.countersHtml(derived(C.newBuild("rogue")), {}), "");
});

test("equipment: the pickers list the catalog, and what is worn, wielded and attuned changes Armor Class and attacks on the derived sheet", () => {
  const pick = Object.fromEntries(Q.pickers(ctx).map(p => [p.id, p]));
  assert.deepEqual(Object.fromEntries(Object.entries(pick).map(([k, p]) => [k, p.options.length])), { weapon: srd.weapons.length, armor: srd.armor.length, gear: srd.gear.length + srd.tools.length + srd["mounts-vehicles"].length, pack: srd.packs.length, magic: srd["magic-items"].length });
  assert.deepEqual(Object.entries(pick).map(([k, p]) => [k, p.custom]), [["weapon", "weapon"], ["armor", "armor"], ["gear", "item"], ["pack", null], ["magic", "magic-item"]]);
  const opt = (kind, id) => pick[kind].options.find(o => C.refOf(o) === id);
  assert.equal(opt("weapon", "longsword").hint, "1d8 slashing · two-handed 1d10 · martial · versatile · 15 gp");
  assert.equal(opt("armor", "chain-mail").hint, "Armor Class 16 · heavy · needs Strength 13 · makes sneaking harder · 75 gp");
  assert.equal(opt("armor", "shield").hint, "+2 Armor Class · shield · 10 gp");
  assert.match(opt("pack", "explorers-pack").hint, /^Backpack, Bedroll, Mess kit, Tinderbox, 10 x Torch/);
  assert.equal(opt("magic", "ring-of-protection").hint, "rare · needs attunement · +1 Armor Class · +1 to saving throws");
  assert.match(Q.pickersHtml(Q.pickers(ctx)), /<select data-eq-add="magic"/);
  const add = (b, kind, id) => Q.addItem(b, opt(kind, id).entry, ctx);
  let b = choose(C.newBuild("fighter"), "option:fighter:fighting-style", ["dueling"]);
  assert.equal(derived(b).ac.value, 12); // 10 + Dexterity
  b = add(add(add(b, "armor", "chain-mail"), "armor", "shield"), "weapon", "longsword");
  let d = derived(b);
  assert.deepEqual([d.ac.value, d.attacks.map(a => [a.name, a.toHit, a.damage])], [18, [["Longsword", 5, "1d8+5"], ["Unarmed strike", 5, "4"]]]); // Dueling +2; no two-handed line with a shield
  // a second suit of armor starts carried; putting it on takes the first off, and the shield stays
  b = add(b, "armor", "leather");
  assert.deepEqual([b.equipment[3], derived(b).ac.value], [{ id: "leather", equipped: false }, 18]);
  b = Q.setItem(b, 3, { equipped: true }, ctx).build;
  assert.deepEqual([b.equipment.map(e => e.equipped !== false), derived(b).ac.value, derived(b).warnings.some(w => w.code === "armor-multiple")], [[false, true, true, true], 11 + 2 + 2, false]);
  // shield off: the longsword gets its two-handed line
  b = Q.setItem(b, 1, { equipped: false }, ctx).build;
  assert.deepEqual(derived(b).attacks.map(a => a.name), ["Longsword", "Longsword (two-handed)", "Unarmed strike"]);
  const rows = Q.rows(b, derived(b), ctx);
  assert.deepEqual(rows.map(r => [r.name, r.kind, r.equipped, r.note]), [["Chain mail", "armor", false, "Carried, not in use."], ["Shield", "shield", false, "Carried, not in use."], ["Longsword", "weapon", true, ""], ["Leather", "armor", true, ""]]);
  assert.match(Q.rowsHtml(rows), /data-eq-equipped="2" checked> In hand/);
  assert.match(Q.summaryHtml(derived(b)), /<b>Armor Class 13<\/b><small>11 \(Leather\) \+ 2 \(Dexterity\)<\/small>/);
  // gear is counted, light weapons stay two rows, javelins are counted. Two hands: with the longsword in one, the first
  // handaxe takes the other and the rest start carried
  b = add(add(add(add(add(add(b, "gear", "rope-hempen-50-feet"), "gear", "rope-hempen-50-feet"), "weapon", "handaxe"), "weapon", "handaxe"), "weapon", "javelin"), "weapon", "javelin");
  assert.deepEqual(b.equipment.slice(4), [{ id: "rope-hempen-50-feet", quantity: 2 }, { id: "handaxe" }, { id: "handaxe", equipped: false }, { id: "javelin", equipped: false, quantity: 2 }]);
  // taking the second handaxe in hand puts the longsword away, the first thing held in the list
  const swap = Q.setItem(b, 6, { equipped: true }, ctx);
  assert.equal(swap.warning, "A hero has two hands: Longsword is now carried, not held.");
  assert.deepEqual(swap.build.equipment.map(e => e.equipped !== false), [false, false, false, true, true, true, true, false]);
  b = Q.setItem(swap.build, 6, { offHand: true }, ctx).build;
  assert.deepEqual(derived(b).attacks.filter(a => a.name === "Handaxe").map(a => [a.damage, a.notes.includes("off hand")]), [["1d6+3", false], ["1d6", true]]);
  b = Q.setItem(b, 4, { quantity: 5 }, ctx).build;
  assert.deepEqual([b.equipment[4].quantity, Q.removeItem(b, 4).equipment.length, Q.setItem(b, 99, { equipped: true }, ctx).build], [5, 7, b]);
});

test("equipment: magic items need attunement to work, a fourth attunement is warned about, and +1 items choose their bonus and base", () => {
  const magic = id => ctx.options["magic-item"].find(o => C.refOf(o) === id);
  let b = Q.addItem(C.newBuild("fighter"), magic("ring-of-protection"), ctx);
  assert.deepEqual([b.equipment, derived(b).ac.value], [[{ id: "ring-of-protection" }], 12]);
  assert.deepEqual(Q.rows(b, derived(b), ctx)[0].note, "Its magic does nothing until you attune to it.");
  let r = Q.setItem(b, 0, { attuned: true }, ctx);
  assert.deepEqual([r.warning, derived(r.build).ac.value, derived(r.build).proficiencies.saves.wis.bonus], ["", 13, 1 + 1]);
  b = r.build;
  for (const id of ["cloak-of-protection", "amulet-of-health"]) { b = Q.addItem(b, magic(id), ctx); r = Q.setItem(b, b.equipment.length - 1, { attuned: true }, ctx); assert.equal(r.warning, ""); b = r.build; }
  assert.deepEqual([derived(b).attunement.used, derived(b).abilities.con.score], [3, 19]);
  b = Q.addItem(b, magic("gauntlets-of-ogre-power"), ctx);
  r = Q.setItem(b, 3, { attuned: true }, ctx);
  assert.equal(r.warning, "You can be attuned to 3 magic items at a time, and this makes 4. End your attunement to another one, or ask your DM.");
  assert.ok(derived(r.build).warnings.some(w => w.code === "too-many-attuned"), "the toggle still goes through: it is a warning");
  assert.equal(derived(Q.setItem(r.build, 0, { attuned: false }, ctx).build).attunement.used, 3);
  // a +1, +2 or +3 weapon: the bonus and what it is made from are drop-downs
  let w = Q.addItem(C.newBuild("fighter"), magic("weapon-1-2-or-3"), ctx);
  const row = Q.rows(w, derived(w), ctx)[0];
  assert.deepEqual([w.equipment[0].bonus, row.bonusChoices, row.baseOptions.length, row.kind], [1, [1, 2, 3], srd.weapons.length, "weapon"]);
  w = Q.setItem(w, 0, { bonus: 2, baseItemId: "greatsword" }, ctx).build;
  assert.deepEqual(derived(w).attacks[0], { name: "Weapon, +1, +2, or +3", itemId: "weapon-1-2-or-3", kind: "weapon", ability: "str", proficient: true, toHit: 2 + 3 + 2, damage: "2d6+5", damageType: "slashing", properties: ["heavy", "two-handed"], range: "5 ft.", notes: [] });
  assert.match(Q.rowsHtml(Q.rows(w, derived(w), ctx)), /<option value="2" selected>\+2<\/option>/);
});

test("starting equipment: the first class's choices as drop-downs, added in one go", () => {
  const kit = Q.starting("fighter", ctx);
  assert.deepEqual(kit.choices.map(c => c.options.map(o => o.label)), [["Chain mail", "Leather and Longbow and Arrows (20)"], ["any martial weapon and Shield", "2 x any martial weapon"], ["Crossbow, light and Crossbow bolts (20)", "2 x Handaxe"], ["Dungeoneer's pack", "Explorer's pack"]]);
  assert.equal(kit.choices[1].options[0].items[0].choices.length, srd.weapons.filter(w => w.category === "martial").length);
  assert.match(Q.startingHtml(kit, []), /<select data-start="0"/);
  let b = Q.applyStarting(C.newBuild("fighter"), "fighter", [{ key: "a" }, { key: "a", picks: ["warhammer"] }, { key: "b" }, { key: "b" }], ctx);
  // the warhammer and the shield fill both hands: the handaxes start carried
  assert.deepEqual(b.equipment, [{ id: "chain-mail" }, { id: "warhammer" }, { id: "shield" }, { id: "handaxe", equipped: false }, { id: "handaxe", equipped: false }, { id: "explorers-pack" }]);
  assert.deepEqual([derived(b).ac.value, derived(b).attacks[0].name, derived(b).warnings.filter(w => w.code !== "armor-stealth").length], [18, "Warhammer", 0]);
  // The Phase 1 acceptance case: battleaxe and shield, then the light crossbow. The crossbow (two-handed) starts carried and is
  // not an attack; taking it in hand puts the battleaxe and the shield away, with a warning; Armor Class follows.
  b = Q.applyStarting(C.newBuild("fighter"), "fighter", [{ key: "a" }, { key: "a", picks: ["battleaxe"] }, { key: "a" }, { key: "a" }], ctx);
  assert.deepEqual(b.equipment.slice(0, 4), [{ id: "chain-mail" }, { id: "battleaxe" }, { id: "shield" }, { id: "crossbow-light", equipped: false }]);
  let d = derived(b);
  assert.deepEqual([d.ac.value, d.hands, d.attacks.map(a => a.name), d.warnings.filter(w => w.code === "hands-full")], [18, { used: 2, max: 2 }, ["Battleaxe", "Unarmed strike"], []]);
  const crossbow = Q.setItem(b, 3, { equipped: true }, ctx);
  assert.equal(crossbow.warning, "A hero has two hands: Battleaxe and Shield are now carried, not held.");
  d = derived(crossbow.build);
  assert.deepEqual([d.ac.value, d.hands.used, d.attacks.map(a => a.name)], [16, 2, ["Crossbow, light", "Unarmed strike"]]);
  // a hero saved before the rule with all three marked held: the shield and the battleaxe stay, the crossbow is shown carried
  const old = { ...b, equipment: [{ id: "chain-mail" }, { id: "battleaxe" }, { id: "crossbow-light" }, { id: "shield" }] };
  d = derived(old);
  assert.deepEqual([d.ac.value, d.attacks.map(a => a.name), d.warnings.filter(w => w.code === "hands-full").map(w => w.message)],
    [18, ["Battleaxe", "Unarmed strike"], ["A hero has two hands: Crossbow, light is carried, not held (in hand: Shield, Battleaxe)"]]);
  const oldRows = Q.rows(old, d, ctx);
  assert.deepEqual([oldRows[2].equipped, oldRows[2].note], [false, "No free hand: carried, not held. Tick it to take it in hand instead."]);
  assert.ok(C.steps(old, d, ctx).find(x => x.id === "equipment").warnings.length, "the equipment step says what to check");
  // saving it marks the crossbow carried in the build; nothing is removed
  assert.deepEqual(Q.settleHands(old, ctx).equipment, [{ id: "chain-mail" }, { id: "battleaxe" }, { id: "crossbow-light", equipped: false }, { id: "shield" }]);
  // a wizard: fixed spellbook, a focus chosen from the list
  const wiz = Q.applyStarting(C.newBuild("wizard"), "wizard", [{ key: "a" }, { key: "b", picks: ["arcane-focus-wand"] }, { key: "a" }], ctx);
  assert.deepEqual(wiz.equipment.map(e => e.id), ["quarterstaff", "arcane-focus-wand", "scholars-pack", "spellbook"]);
  assert.equal(Q.starting("wizard", ctx).fixed.label, "Spellbook");
});

test("the three helper files also run as plain browser scripts on top of the engine", () => {
  const E = { rulesets: require("../engine/rulesets.js"), races: require("../engine/races-2014.js"), classes: require("../engine/classes-2014.js"), subclasses: Subclasses, backgrounds: require("../engine/backgrounds-2014.js"),
    multiclass: require("../engine/multiclass-2014.js"), build: require("../engine/character-build.js"), options: Options, spellcasting: require("../engine/spellcasting-2014.js"),
    derive: require("../engine/derive-sheet.js"), buildSheet: BuildSheet };
  const page = vm.createContext({ DiabolicEngine: E });
  for (const f of ["builder-core.js", "builder-spells.js", "builder-equipment.js"]) vm.runInContext(fs.readFileSync(path.join(app, "client", f), "utf8"), page);
  page.ctx = ctx;
  const out = vm.runInContext(`(() => { const b = BuilderCore.addLevel(BuilderCore.newBuild("wizard"), "wizard"), d = BuilderCore.derive(b, ctx.catalogs).derived;
    return JSON.stringify([typeof module, BuilderCore.groups(b, d, ctx).map(g => g.key), BuilderSpells.status(b, d, ctx).todo, BuilderEquipment.pickers(ctx).length]); })()`, page);
  assert.deepEqual(JSON.parse(out), ["undefined", ["race", "race.language", "subclass:wizard", "background", "skills:wizard", "languages"], 3 + 5 + 8, 5]);
  // the page loads them after the engine, before the screen
  const html = fs.readFileSync(path.join(app, "client", "index.html"), "utf8");
  assert.match(html, /<script src="\/engine\/bundle\.js"><\/script>\s*<script src="builder-core\.js"><\/script>\s*<script src="builder-spells\.js"><\/script>\s*<script src="builder-equipment\.js"><\/script>\s*<script src="builder\.js"><\/script>/);
});

// ---- a hero saved before every step was done
test("Save with steps left open: the list of what the hero still needs, and Finish for me fills it with the usual choices", () => {
  const HeroSpells = require("../engine/hero-spells.js"), helpers = { spells: S, equipment: Q, starter: HeroSpells.starter };
  for (const cls of ["barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "warlock", "wizard"]) for (const level of [1, 5]) {
    const b = levels(C.changeClass(C.newBuild("fighter"), "fighter", cls), cls, level - 1), d = derived(b), needs = C.unfinished(b, d, ctx, helpers), tag = cls + " " + level;
    assert.ok(needs.includes("Skills, tools and languages") && needs.includes("A weapon") === (cls !== "monk"), tag + ": " + needs.join(", ")); // a monk's hands are its weapon
    if (S.status(b, d, ctx).todo) assert.ok(needs.includes("Spells"), tag);
    const done = C.finishBuild(b, ctx, helpers), dd = derived(done);
    assert.deepEqual(C.unfinished(done, dd, ctx, helpers), [], tag);
    assert.equal(pendingCount(dd), 0, tag);
    assert.ok(dd.attacks.some(a => /\dd\d/.test(a.damage)), tag + " has an attack that rolls dice: " + dd.attacks.map(a => a.name + " " + a.damage).join("; "));
    if (cls !== "monk") assert.ok(done.equipment.length > 0, tag + " carries its class's starting equipment");
    assert.deepEqual(done.advancement.map(e => e.classId), b.advancement.map(e => e.classId), tag);
  }
  // what the player chose is kept: the rogue's own skills and weapon, and nothing is added to a finished hero
  let rogue = C.changeClass(C.newBuild("fighter"), "fighter", "rogue");
  rogue = choose(rogue, "skills:rogue", ["Stealth", "Acrobatics", "Deception", "Insight"]);
  rogue = Q.addItem(rogue, ctx.options.weapon.find(o => o.name === "Shortbow"), ctx);
  const done = C.finishBuild(rogue, ctx, helpers);
  assert.deepEqual(done.choices.skills.rogue, ["Stealth", "Acrobatics", "Deception", "Insight"]);
  assert.deepEqual(done.equipment.map(e => e.name || e.id), rogue.equipment.map(e => e.name || e.id), "already armed: no starting kit on top");
  assert.deepEqual(C.finishBuild(done, ctx, helpers), done, "a finished hero is left as it is");
  // the screen: Save asks first, players get one button, the DM may also save as it is
  const page = fs.readFileSync(path.join(app, "client", "builder.js"), "utf8");
  assert.match(page, /const needs = C\.unfinished\(B\.build, B\.derived, data\.ctx, finishers\(\)\);\s+if \(needs\.length\) \{ B\.needs = needs; B\.message = ""; return render\(\); \}\s+return save\(button\);/);
  assert.match(page, /if \(t\.id === "bdSave"\) return saveAsked\(t\);/);
  assert.match(page, /<b>Your hero still needs:<\/b> \$\{esc\(B\.needs\.join\(", "\)\)\}\./);
  assert.match(page, /<button type="button" id="bdFinish" class="go">Finish for me<\/button>\$\{isDM\(\) \? /);
  assert.match(page, /if \(t\.id === "bdFinish"\) B\.build = C\.finishBuild\(B\.build, data\.ctx, finishers\(\)\);/);
});

test("a tool the table or the campaign made is one to be trained in, and stops no hero from being worked out", () => {
  const mine = Rules.cleanStored([{ id: "tide-harp-x1y2z3", kind: "item", name: "Tide Harp", tool: true, creator: "DM" }]);
  const campaign = { version: 1, entries: [{ kind: "item", id: "l".repeat(60), name: "Long Tool", tool: true }] };
  const cat = Rules.createRulesCatalog({ srd, custom: mine, campaign }), options = Object.fromEntries(KINDS.map(k => [k, cat.list(k)]));
  const c = { catalogs: BuildSheet.catalogsFor(srd, BuildSheet.EXTRA_KINDS.flatMap(k => options[k].filter(o => o.source !== "srd"))), lists: options, options };
  assert.deepEqual(cat.warnings, []);
  assert.deepEqual(derived(C.newBuild(), c).warnings.filter(w => /background/.test(w.code)), []);
  const tools = ["custom:item:tide-harp-x1y2z3", "campaign:item:" + "l".repeat(60)];
  const dockhand = { id: "dockhand", name: "Dockhand", skills: ["Athletics", "Perception"], tools: [], toolChoices: 2, languageChoices: 0, feature: { id: "docks", name: "Docks" }, equipment: [], gold: 0 };
  const b = BuildSheet.cleanBuild({ ...C.newBuild(), custom: { backgrounds: [dockhand] }, backgroundId: "dockhand", background: { tools } });
  assert.deepEqual(b.background.tools, tools, "a full id is not cut short");
  assert.ok(C.backgroundOptions(b, c).some(o => o.id === "dockhand"));
  for (const id of tools) assert.ok(JSON.stringify(derived(b, c).proficiencies.tools).includes(id), id);
});

test("a subclass or background of the table's own keeps its full id in the build", () => {
  const lists = { class: [{ id: "custom:class:tide-blade-aaaaaa", kind: "class", source: "custom", name: "Tide Blade", subclassOf: "fighter", featuresByLevel: [{ level: 3, name: "Undertow" }] }],
    background: [{ id: "custom:background:dockhand-bbbbbb", kind: "background", source: "custom", name: "Dockhand", skills: ["Athletics", "Perception"] }] };
  const own = { ...ctx, lists: { ...ctx.lists, ...lists } };
  const b = choose(choose(levels(C.newBuild(), "fighter", 3), "subclass:fighter", ["custom:class:tide-blade-aaaaaa"], own), "background", ["custom:background:dockhand-bbbbbb"], own);
  assert.deepEqual([b.custom.subclasses[0].ref, b.custom.backgrounds[0].ref], ["custom:class:tide-blade-aaaaaa", "custom:background:dockhand-bbbbbb"]);
  assert.deepEqual([derived(b).classes[0].subclassName, derived(b).background.name || derived(b).background], ["Tide Blade", "Dockhand"]);
});
