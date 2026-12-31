"use strict";
// A class made at home: read from a file, chosen in the hero builder, played at every level, and gone from every other hero.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const Rules = require("../engine/rules-catalog.js"), Kinds = require("../engine/homebrew-kinds.js"), Homebrew = require("../engine/homebrew-class.js"), Classes = require("../engine/classes-2014.js");
const BuildSheet = require("../engine/build-sheet.js"), LevelUp = require("../engine/level-up.js"), HeroAdd = require("../engine/hero-add.js"), HeroSpells = require("../engine/hero-spells.js"), Subclasses = require("../engine/subclasses-2014.js");
const { preview } = require("../engine/homebrew-preview.js"), C = require("../client/builder-core.js"), Q = require("../client/builder-equipment.js"), S = require("../client/builder-spells.js");

const dir = path.join(__dirname, "..", "catalogs", "srd-5.1"), srd = Object.fromEntries(fs.readdirSync(dir).filter(f => f.endsWith(".json")).map(f => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))]));
const tide = (more = {}, casting = {}) => ({ text: "Keeps the tides.", hitDie: 8, saves: ["wis", "con"], armor: ["light", "shields"], weapons: ["simple", "trident"], tools: ["herbalism-kit"], skillCount: 2, skills: ["Nature", "Insight", "Survival", "Medicine"],
  featuresByLevel: [{ level: 1, name: "Tide Sense", text: "You feel water." }, { level: 5, name: "Undertow" }, { level: 20, name: "The Deep" }], attacksByLevel: [{ level: 5, count: 2 }],
  casting: { type: "full", ability: "wis", mode: "prepared", cantrips: [{ level: 1, count: 2 }, { level: 4, count: 3 }], lists: ["druid"], spells: ["srd-5-1:spell:sacred-flame"], ...casting },
  pathLevel: 3, paths: [{ id: "storm", name: "Path of Storms", featuresByLevel: [{ level: 3, name: "Thunderhead", text: "Boom." }, { level: 7, name: "Squall" }] }, { id: "calm", name: "Path of Calm", featuresByLevel: [{ level: 3, name: "Still Water" }] }],
  gear: [{ id: "srd-5-1:weapon:trident", quantity: 1 }, { id: "srd-5-1:weapon:dagger", quantity: 2 }], ...more });
const KNOWN = { mode: "known", known: [{ level: 1, count: 2 }, { level: 3, count: 4 }, { level: 9, count: 10 }] };
const plain = tide({ hitDie: 12, casting: undefined, paths: undefined, pathLevel: undefined, improvementLevels: [4, 6] });
const errors = data => Kinds.validators.class({ name: "Tidecaller", data }).filter(f => f.severity === "error");
// what the hero builder has when a game uses these classes
function game(entries) {
  const rows = entries.map(([id, data, kind = "class"]) => ({ ...Kinds.optionOf({ kind, id, name: id[0].toUpperCase() + id.slice(1), data: JSON.parse(JSON.stringify(data)) }), collection: { id: "a", author: "a", version: "1" } }));
  const cat = Rules.createRulesCatalog({ srd, homebrew: { "hb-a": rows } }); assert.deepEqual(cat.warnings, []);
  const lists = Object.fromEntries(Rules.KINDS.map(k => [k, cat.list(k)]));
  return { cat, lists, options: lists, catalogs: BuildSheet.catalogsFor(srd, BuildSheet.EXTRA_KINDS.flatMap(k => lists[k]).filter(o => o.source !== "srd")) };
}
const start = (ctx, id) => C.changeClass(C.newBuild(), "fighter", "hb-a:class:" + id, ctx);
const derived = (b, ctx) => { const r = C.derive(b, ctx.catalogs); assert.equal(r.error, undefined); return r.derived; };
const names = d => d.features.filter(f => /^(Tide Sense|Undertow|The Deep|Thunderhead|Squall)$/.test(f.name)).map(f => f.name).sort();

test("a class in a file is read, and what is wrong with it is told at its place", () => {
  assert.deepEqual(errors(tide()), []); assert.deepEqual(errors(tide({}, KNOWN)), []); assert.deepEqual(errors(JSON.parse(JSON.stringify(plain))), []);
  const at = data => errors(data).map(f => f.path);
  for (const [more, casting, paths] of [
    [{ hitDie: 7 }, {}, ["/data/hitDie"]], [{ saves: ["wis"] }, {}, ["/data/saves"]], [{ saves: ["wis", "wis"] }, {}, ["/data/saves"]], [{ skills: ["Swimming"] }, {}, ["/data/skills"]],
    [{ skillCount: 5 }, {}, ["/data/skillCount"]], [{ improvementLevels: [8, 4] }, {}, ["/data/improvementLevels"]], [{ attacksByLevel: [{ level: 5, count: 9 }] }, {}, ["/data/attacksByLevel"]],
    [{ featuresByLevel: [{ level: 21, name: "x" }] }, {}, ["/data/featuresByLevel/0"]], [{ featuresByLevel: [{ level: 1, name: "x" }, { level: 1, name: "X" }] }, {}, ["/data/featuresByLevel/1/name"]],
    [{}, { type: "third" }, ["/data/casting/type"]], [{}, { mode: "known" }, ["/data/casting/known"]], [{}, { slots: 3 }, ["/data/casting/slots"]], [{}, { lists: ["tidecaller"] }, ["/data/casting/lists"]],
    [{ pathLevel: undefined }, {}, ["/data/pathLevel"]], [{ paths: [] }, {}, ["/data/paths"]], [{ paths: [{ id: "a", name: "A", featuresByLevel: [{ level: 2, name: "x" }, { level: 3, name: "y" }] }] }, {}, ["/data/paths/0/featuresByLevel/0/level"]],
    [{ paths: [{ id: "a", name: "A", featuresByLevel: [{ level: 7, name: "x" }] }] }, {}, ["/data/paths/0/featuresByLevel"]], [{ gear: [{ id: "rope", quantity: 1 }] }, {}, ["/data/gear"]], [{ subclassOf: "rogue" }, {}, ["/data/subclassOf"]],
  ]) assert.deepEqual(at(tide(more, casting)), paths, JSON.stringify([more, casting]));
  assert.deepEqual(errors({ text: "x" }).map(f => [f.code, f.path]).filter(f => f[0] === "FIELD_MISSING").map(f => f[1]), ["/data/saves", "/data/skills", "/data/featuresByLevel"]);
  assert.match(errors(tide({ featuresByLevel: Array.from({ length: 60 }, (_, i) => ({ level: 1, name: i + "x".repeat(110) })), paths: Array.from({ length: 12 }, (_, i) => ({ id: "p" + i, name: "P", featuresByLevel: Array.from({ length: 10 }, (_, j) => ({ level: 3, name: j + "y".repeat(110) })) })) }))[0].message, /too large/);
  for (const bad of [null, [], 3, "x", { featuresByLevel: 3, casting: 3, paths: {}, gear: {} }, { saves: {}, paths: [null], featuresByLevel: [null] }]) assert.equal(Homebrew.read(bad), null);
});

test("a class names its gear and spells, and shares its id with no path of the same file", () => {
  const pack = entries => preview({ format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id: "a", author: "A" }, packVersion: "1.0.0", ruleset: "5e-2014", license: { id: "CC0-1.0", redistribution: "allowed" }, entries },
    { known: new Set(["srd-5-1:spell:sacred-flame", "srd-5-1:weapon:trident", "srd-5-1:weapon:dagger"]) }), one = (data = tide(), id = "tidecaller") => ({ kind: "class", id, name: "T", data });
  const spell = { kind: "spell", id: "swell", name: "Swell", data: { level: 1, text: "x" } }, sub = { kind: "subclass", id: "tidecaller", name: "S", data: { subclassOf: "rogue", featuresByLevel: [{ level: 3, name: "x" }], text: "x" } };
  assert.equal(pack([one()]).usable, true); assert.equal(pack([one(tide({}, { spells: ["hb-a:spell:swell"] })), spell]).usable, true);
  assert.deepEqual(pack([one(tide({}, { spells: ["hb-a:spell:swell"] }))]).findings.map(f => [f.code, f.path]), [["UNRESOLVED_REFERENCE", "/data/casting/spells/0"]]);
  assert.deepEqual(pack([one(tide({ gear: [{ id: "srd-5-1:item:moon", quantity: 1 }] }))]).findings.map(f => f.path), ["/data/gear/0/id"]);
  assert.deepEqual(pack([one(), sub]).findings.filter(f => f.severity === "error").map(f => [f.index, f.code]), [[0, "DUPLICATE_ENTRY"], [1, "DUPLICATE_ENTRY"]]);
  assert.deepEqual(Kinds.references.class({ data: tide({}, { spells: ["hb-a:spell:swell", "srd-5-1:spell:light"] }) }), [{ ref: "hb-a:spell:swell", path: "/data/casting/spells/0", relation: "offers" }]);
});

test("a hero of a homebrew class gets its numbers and features at every level, up to 20 and back down", () => {
  const ctx = game([["tidecaller", tide()], ["seer", tide({}, KNOWN)], ["diver", plain], ["half", tide({}, { type: "half" })], ["pact", tide({}, { type: "pact" })]]);
  assert.match(ctx.cat.get("hb-a:class:tidecaller").text, /Level 1, Tide Sense\. You feel water\.\n\nPath of Storms\. Level 3, Thunderhead\. Boom\./);
  for (const id of ["tidecaller", "seer", "diver", "half", "pact"]) {
    let b = start(ctx, id); const steps = [], paths = id !== "diver";
    for (;; b = C.addLevel(b, id)) {
      const n = b.advancement.length; if (paths && n === 3) b = C.setChoice(b, "subclass:" + id, ["storm"], ctx);
      b = BuildSheet.cleanBuild(b); const d = derived(b, ctx), c = d.spellcasting.classes[id]; steps[n] = JSON.stringify(d);
      assert.deepEqual(names(d), ["Tide Sense", n >= 5 && "Undertow", n >= 20 && "The Deep", paths && n >= 3 && "Thunderhead", paths && n >= 7 && "Squall"].filter(Boolean).sort(), id + " " + n);
      assert.equal(d.hp.max, (id === "diver" ? 12 + (n - 1) * 7 : 8 + (n - 1) * 5) + n * d.abilities.con.mod, id + " " + n);
      assert.equal(C.improvementSlots(b).length, (id === "diver" ? [4, 6] : [4, 8, 12, 16, 19]).filter(l => l <= n).length);
      if (id === "diver") assert.equal(c, undefined);
      if (id === "tidecaller") assert.deepEqual([c.prepared, c.cantripsKnown, c.maxSpellLevel], [n + 3, n < 4 ? 2 : 3, Math.min(9, Math.ceil(n / 2))]);
      if (id === "seer") assert.deepEqual([c.mode, c.spellsKnown, c.prepared], ["known", n < 3 ? 2 : n < 9 ? 4 : 10, null]);
      if (id === "half") assert.equal(c ? c.maxSpellLevel : 0, n < 2 ? 0 : Math.ceil(n / 4));
      if (id === "pact") assert.equal(d.spellcasting.pact.count, n < 2 ? 1 : n < 11 ? 2 : n < 17 ? 3 : 4);
      if (n === 20) break;
    }
    while (b.advancement.length > 3) { b = C.removeLevel(b, id); assert.equal(JSON.stringify(derived(b, ctx)), steps[b.advancement.length], id + " back at " + b.advancement.length); }
  }
});

test("such a hero is saved, read back and levelled up without its collection, by the level-up as by the builder", () => {
  const ctx = game([["seer", tide({}, KNOWN)]]), away = { catalogs: BuildSheet.catalogsFor(srd, []) };
  let b = start(ctx, "seer"); const view = S.casting(b, derived(b, ctx), ctx)[0];
  assert.ok(view.list.some(s => s.id === "sacred-flame"), "a spell it names itself"); assert.ok(view.list.some(s => s.id === "druidcraft"), "the list it borrows"); assert.ok(!view.list.some(s => s.id === "fire-bolt"));
  b = S.toggleSpell(b, derived(b, ctx), ctx, "seer", "sacred-flame").build; b = Q.applyStarting(b, "seer", {}, ctx);
  assert.deepEqual(b.equipment.map(e => [e.id, e.qty || 1]), [["trident", 1], ["dagger", 1], ["dagger", 1]], "a weapon is a row of its own");
  let sheet = { id: "h", name: "Una", build: BuildSheet.cleanBuild(b), rolls: {} }; BuildSheet.applyBuild(sheet, away.catalogs);
  assert.deepEqual([sheet.classes, sheet.level, /Seer/.test(sheet.cls)], [[{ classId: "seer", level: 1 }], 1, true]);
  assert.equal(sheet.build.custom.classes[0].ref, "hb-a:class:seer"); assert.ok(sheet.build.spells.some(s => s.id === "sacred-flame" && s.classId === "seer"));
  sheet = JSON.parse(JSON.stringify(sheet)); assert.equal(BuildSheet.repairStored(sheet, () => away.catalogs), false, "nothing of it is lost on the way");
  assert.ok(HeroAdd.options(sheet, away.catalogs).list.some(x => x.name === "The Deep"));
  const known = [];
  for (const { level, plan, sheet: s } of LevelUp.walk(sheet, away.catalogs, 20, s => { s.build = BuildSheet.cleanBuild(s.build); BuildSheet.applyBuild(s, away.catalogs); return JSON.parse(JSON.stringify(s)); })) {
    const d = derived(s.build, away); known[level] = d.spells.filter(x => x.source === "class" && x.level > 0).length; sheet = s;
    assert.equal(plan.choices.some(c => c.kind === "subclass"), level === 3); assert.equal(plan.choices.some(c => c.key === "asi"), [4, 8, 12, 16, 19].includes(level), "level " + level);
    assert.ok(names(d).includes("Tide Sense")); assert.equal(names(d).includes("Squall"), level >= 7);
    assert.equal(s.classes[0].level, level); assert.ok(HeroSpells.list(d, s.play, away.catalogs).length);
  }
  assert.equal(sheet.level, 20); assert.ok(known[3] > known[2] && known[9] > known[8], known.join());
  assert.deepEqual(BuildSheet.cleanBuild(BuildSheet.setClassLevels(sheet.build, [{ classId: "fighter", level: 2 }])).custom?.classes, undefined, "and it goes when the hero has no level in it");
});

test("a homebrew class is offered first, alone, and changed for another without a trace", () => {
  const ctx = game([["tidecaller", tide()], ["fighter", plain], ["guide", { subclassOf: "ranger", featuresByLevel: [{ level: 3, name: "x" }] }, "subclass"]]), offered = b => C.classOptions(b, derived(b, ctx), ctx).filter(o => o.alone).map(o => o.id);
  assert.deepEqual(offered(C.newBuild()), ["hb-a:class:fighter", "hb-a:class:tidecaller"], "a path is not a class");
  let b = start(ctx, "tidecaller"); assert.equal(C.classOptions(b, derived(b, ctx), ctx).find(o => o.taken).id, "tidecaller");
  assert.ok(C.classOptions(b, derived(b, ctx), ctx).every(o => o.alone)); assert.equal(b.baseAbilities.wis, 15);
  assert.throws(() => C.addLevel(b, "wizard"), /cannot be combined/); assert.throws(() => C.changeClass(C.addLevel(C.newBuild(), "wizard"), "fighter", "hb-a:class:tidecaller", ctx), /cannot be combined/);
  assert.throws(() => BuildSheet.cleanBuild({ ...b, advancement: [...b.advancement, { classId: "wizard" }] }), /cannot be combined/);
  const sheet = { name: "U", level: 1, build: BuildSheet.cleanBuild(b), rolls: {} }; BuildSheet.applyBuild(sheet, ctx.catalogs);
  assert.ok(LevelUp.plan(sheet, ctx.catalogs).adds.every(a => /homebrew class/.test(a.blocked || a.why || JSON.stringify(a))));
  const own = start(ctx, "fighter"); assert.equal(own.advancement[0].classId, "fighter-homebrew", "never mistaken for the game's own"); assert.equal(derived(own, ctx).hp.max, 12 + derived(own, ctx).abilities.con.mod);
  b = C.changeClass(b, "tidecaller", "hb-a:class:fighter", ctx); assert.deepEqual(b.custom.classes.map(c => c.id), ["fighter-homebrew"]);
  b = C.changeClass(b, "fighter-homebrew", "rogue", ctx); assert.equal((b.custom || {}).classes, undefined); assert.equal(b.advancement[0].classId, "rogue");
});

test("\"Finish for me\" leaves nothing open for such a hero", () => {
  const ctx = game([["tidecaller", tide()], ["seer", tide({}, KNOWN)], ["diver", plain]]), helpers = { spells: S, equipment: Q, starter: HeroSpells.starter };
  for (const id of ["tidecaller", "seer", "diver"]) {
    let b = start(ctx, id); while (b.advancement.length < 5) b = C.addLevel(b, id);
    b = C.finishBuild(b, ctx, helpers); const d = derived(b, ctx);
    assert.deepEqual(C.unfinished(b, d, ctx, helpers), [], id); assert.ok(d.attacks.some(a => /trident/i.test(a.name)));
    if (id !== "diver") assert.deepEqual([b.subclasses[id], C.subclassOptions(b, id, ctx).map(o => o.source)], ["storm", ["homebrew", "homebrew"]]);
  }
});

test("a class is known for its own hero only, also after an error", () => {
  const ctx = game([["tidecaller", tide()]]), b = start(ctx, "tidecaller"), unknown = () => assert.throws(() => Classes.getClass("tidecaller"), /Unknown class/);
  derived(b, ctx); unknown();
  assert.throws(() => Classes.within(b, () => { assert.equal(Classes.getClass("tidecaller").hitDie, 8); Classes.within({}, unknown); assert.equal(Subclasses.unlockOf("tidecaller"), 3); throw new Error("stop"); }), /stop/); unknown();
  assert.equal(Classes.listClasses().length, 12);
  assert.throws(() => BuildSheet.cleanBuild({ ...b, custom: { classes: [{ ...b.custom.classes[0], hitDie: 1000 }] } }), /Unknown/);
  assert.throws(() => BuildSheet.cleanBuild({ ...b, custom: { classes: [{ ...b.custom.classes[0], id: "wizard" }] } }), /Unknown/);
  assert.throws(() => BuildSheet.cleanBuild({ ...b, custom: {} }), /Unknown/);
  for (const id of ["__proto__", "constructor", "toString"]) assert.equal(Classes.isClass(id), false);
});

test("a class is called by its name and never by the id it was given, and a class without gear says so", () => {
  const ctx = game([["lamplighter-q85sdq", tide({ gear: undefined })]]), b = start(ctx, "lamplighter-q85sdq"); b.advancement = Array.from({ length: 4 }, () => ({ classId: "lamplighter-q85sdq" }));
  const d = derived(b, ctx), name = "Lamplighter-q85sdq"; // (what the helper above calls it)
  const labels = [...C.groups(b, d, ctx).map(g => g.label), ...C.improvementSlots(b, ctx).map(s => s.className), ...d.warnings.map(w => w.message), ...d.pending.map(w => w.message || "")].join("|");
  assert.ok(labels.includes(name)); assert.doesNotMatch(labels, /Lamplighter Q85sdq/);
  const kit = Q.starting("lamplighter-q85sdq", ctx, b); assert.equal(kit.className, name);
  const html = Q.startingHtml(kit, {}); assert.match(html, /Nothing says what a new Lamplighter-q85sdq sets out with/); assert.doesNotMatch(html, /And always/);
});
test("a homebrew path or background is called homebrew in the list also once it is chosen", () => {
  const ctx = game([["wicks", { subclassOf: "fighter", text: "x", featuresByLevel: [{ level: 3, name: "Wick Strike" }] }, "subclass"], ["harbor-child", { text: "x", skills: ["Athletics", "Perception"], feature: "Docks" }, "background"]]);
  let b = C.newBuild(); b.advancement = Array.from({ length: 3 }, () => ({ classId: "fighter" }));
  const from = (key, id) => C.groups(b, derived(b, ctx), ctx).find(g => g.key === key).options.find(o => o.name === id).source;
  for (const [key, name] of [["subclass:fighter", "Wicks"], ["background", "Harbor-child"]]) {
    assert.equal(from(key, name), "homebrew"); b = C.setChoice(b, key, C.groups(b, derived(b, ctx), ctx).find(g => g.key === key).options.find(o => o.name === name).id, ctx); assert.equal(from(key, name), "homebrew", name + " when it is chosen");
  }
});
