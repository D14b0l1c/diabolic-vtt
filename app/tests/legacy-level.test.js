// Run from repository root: node --test app/tests/legacy-level.test.js
// A level gained, or a class list changed, on a sheet without a build: the hit points and the quick builder's attack bonuses
// follow, by the same rule the quick builder uses when it makes a hero, and a number somebody typed is left alone. A sheet with
// a build gets its levels in the build. Either way the player and the DM are told in one line.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const Legacy = require("../engine/legacy-level.js");
const BuildSheet = require("../engine/build-sheet.js");
const { baseMaxHp } = require("../engine/multiclass-2014.js");
const { deriveSheet } = require("../engine/derive-sheet.js");

const app = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(app, f), "utf8").replace(/\r/g, "");
const server = read("server.js"), playerJs = read("client/player.js");
const plain = v => JSON.parse(JSON.stringify(v));
const between = (from, to) => { const i = server.indexOf(from), j = server.indexOf(to, i); assert.ok(i >= 0 && j > i, "marker: " + from); return server.slice(i, j); };
const appRequire = p => require(path.resolve(app, p));
const srd = Object.fromEntries(["weapons", "armor", "gear", "tools", "packs", "magic-items", "spells", "feats", "conditions"].map(f => [f, JSON.parse(read("catalogs/srd-5.1/" + f + ".json"))]));
const catalogs = BuildSheet.catalogsFor(srd, []);
// the quick builder's own kit code, as the page runs it
const kit = vm.runInNewContext("const mod = s => Math.floor((s - 10) / 2), sg = n => (n >= 0 ? '+' : '') + n;\n" +
  playerJs.slice(playerJs.indexOf("const KITS ="), playerJs.indexOf("let mhSave")) + "\n({ KITS, kitSheet, addCasterKit })");
const quick = (id, name, cls, extra) => ({ id, ...plain(kit.kitSheet(name, cls)), classes: [{ classId: cls.toLowerCase(), level: 1 }], cls: cls + " 1", ...extra });

function game() {
  const state = { map: "/hall", sheets: [], tokens: [], init: {}, visits: {}, grid: {}, groups: [], campaign: {}, expedition: null, chat: [] };
  const said = [];
  const act = vm.runInNewContext([between("const num =", "const CONDS ="), between("function act(a)", "// ---------- http ----------")].join("\n") + "\nact", {
    state, crypto, require: appRequire, save() {}, broadcastState() {}, broadcast() {}, chat: e => said.push(plain(e)), console: { error() {} },
    fs: { writeFileSync() {} }, path, DATA: "/test", GAME_DIR: "/test", BuildSheet, deriveCatalogs: () => catalogs,
    catalog: () => ({ maps: [{ url: "/hall", name: "Hall" }], monsters: [], doors: [] }), validMap: url => url === "/hall",
    heroUrl: sh => sh.token || "/letter/" + sh.name[0] + ".svg", putSheetToken() {}, milestoneSeen: new Set(),
  });
  const dm = a => act({ ...a, role: "dm", who: "DM" });
  const player = (who, a) => act({ ...a, role: "player", who });
  const sheet = id => plain(state.sheets.find(s => s.id === id));
  return { state, said, dm, player, sheet, notes: () => said.filter(e => e.levelNote), secret: () => said.filter(e => e.secret).map(e => e.text) };
}
const rows = (...pairs) => pairs.map(([classId, level]) => ({ classId, level }));

// ---------- the reported steps ----------
test("+1 level to all twice, then Edit classes: hit points and attack bonuses follow the level", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: quick("hero-00a", "Test Hero A", "Fighter"), owner: "Player one" });
  g.dm({ type: "sheet", sheet: quick("hero-00b", "Test Hero B", "Wizard"), owner: "Player two" });
  assert.deepEqual([g.sheet("hero-00a").hp, g.sheet("hero-00a").hpMax, g.sheet("hero-00b").hpMax, g.sheet("hero-00b").attacks[0].hit], [12, 12, 8, 5]);
  g.dm({ type: "levelUp" }); g.dm({ type: "levelUp" });
  const a = g.sheet("hero-00a"), b = g.sheet("hero-00b");
  assert.deepEqual([a.level, a.cls, a.hitDice, a.hp, a.hpMax], [3, "Fighter 3", "3d10", 28, 28], "Fighter 3: 12, then 6 + 2 twice");
  assert.deepEqual([b.level, b.cls, b.hitDice, b.hp, b.hpMax], [3, "Wizard 3", "3d6", 20, 20], "Wizard 3: 8, then 4 + 2 twice");
  // the owner is told, privately, once per level up; the DM gets one line for the whole party
  assert.deepEqual(g.notes().map(e => [e.to, e.text]), [
    [["Player one"], "Test Hero A is now level 2: HP 12 → 20, proficiency +2"], [["Player two"], "Test Hero B is now level 2: HP 8 → 14, proficiency +2"],
    [["Player one"], "Test Hero A is now level 3: HP 20 → 28, proficiency +2"], [["Player two"], "Test Hero B is now level 3: HP 14 → 20, proficiency +2"]]);
  assert.equal(g.secret().at(-1), "🔒 Test Hero A is now level 3: HP 20 → 28, proficiency +2 · Test Hero B is now level 3: HP 14 → 20, proficiency +2");
  // Edit classes: Wizard 3 / Cleric 2
  g.player("Player two", { type: "sheetClasses", id: "hero-00b", classes: rows(["wizard", 3], ["cleric", 2]) });
  const c = g.sheet("hero-00b");
  assert.deepEqual([c.level, c.cls, c.hitDice, c.hp, c.hpMax], [5, "Wizard 3 / Cleric 2", "2d8 + 3d6", 34, 34], "two cleric levels: 5 + 2 each");
  assert.deepEqual(c.attacks.map(x => [x.name, x.hit]), [["Fire Bolt (spell)", 6], ["Quarterstaff", 2]], "proficiency +3 at level 5: +5 becomes +6, +1 becomes +2");
  assert.deepEqual(g.notes().at(-1), { sys: true, to: ["Player two"], levelNote: true, text: "Test Hero B is now level 5: HP 20 → 34, proficiency +3" });
  assert.equal(g.secret().at(-1), "🔒 Test Hero B is now level 5: HP 20 → 34, proficiency +3");
  assert.equal(c.owner, "Player two"); assert.equal(c.room, "/hall");
});

test("the level-up rule is the quick builder's: a hero levelled up equals the same hero made at that level", () => {
  for (const cls of Object.keys(kit.KITS)) for (const to of [2, 5, 9, 20]) {
    const g = game();
    g.dm({ type: "sheet", sheet: quick("hero-001", "Hero", cls), owner: "Player one" });
    for (let i = 1; i < to; i++) g.dm({ type: "levelUp" });
    const s = g.sheet("hero-001"), k = kit.KITS[cls], con = s.abil.con, m = Math.floor((con - 10) / 2);
    // what the hero wizard writes at creation: the kit's level 1 hit points plus max(1, die / 2 + 1 + Con) for each further level
    // (a draconic sorcerer has one more for each level)
    const made = k.die + m + (to - 1) * Math.max(1, k.die / 2 + 1 + m) + (cls === "Sorcerer" ? to : 0);
    assert.deepEqual([s.level, s.hpMax, s.hp], [to, made, made], cls + " " + to);
    assert.equal(s.hpMax - (cls === "Sorcerer" ? to : 0), baseMaxHp(Array.from({ length: to }, () => ({ classId: cls.toLowerCase() })), con), "and the engine's one hit point function agrees");
    const p = Legacy.proficiency(to);
    assert.deepEqual(s.attacks.map(x => x.hit), plain(kit.kitSheet("Hero", cls)).attacks.map(x => x.hit - 2 + p), cls + " " + to + ": attack bonuses carry that level's proficiency");
  }
  assert.deepEqual([1, 4, 5, 8, 9, 12, 13, 16, 17, 20].map(Legacy.proficiency), [2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
});

test("the hero wizard gives a hero made above level 1 that level's proficiency on its attack lines", () => {
  const go = playerJs.slice(playerJs.indexOf('if (t.id === "wzGo")'), playerJs.indexOf('box.querySelector("#wzName").select()'));
  assert.match(go, /for \(const x of s\.attacks\) x\.hit \+= prof\(s\) - 2;/);
  assert.ok(go.indexOf("x.hit += prof(s) - 2") > go.indexOf("addCasterKit(s, chosen)") && go.indexOf("x.hit += prof(s) - 2") < go.indexOf("await send("));
});

test("the table of quick-builder attack lines matches the kits", () => {
  const fromKits = {};
  for (const k of Object.values(kit.KITS)) for (const [name, ability] of k.attacks) { assert.ok(!fromKits[name] || fromKits[name] === ability, name); fromKits[name] = ability; }
  assert.deepEqual({ ...Legacy.KIT_ATTACKS }, plain(fromKits));
  assert.deepEqual(Legacy.NAMES, Object.keys(kit.KITS));
});

// ---------- hand-edited numbers ----------
test("a number somebody typed is left alone: only an untouched quick-builder bonus moves with the proficiency bonus", () => {
  const g = game();
  const s = quick("hero-001", "Hero", "Fighter", { level: 4, cls: "Fighter 4", classes: rows(["fighter", 4]), hp: 30, hpMax: 41, attacks: [
    { name: "Longsword", hit: 5, dmg: "1d8+3 slashing" },         // as generated: +2 proficiency, Strength 16
    { name: "Longsword", hit: 7, dmg: "1d8+4 slashing" },         // typed: a +2 magic sword on top
    { name: "Dagger", hit: 4, dmg: "1d4+2 piercing" },            // as generated for Dexterity 14
    { name: "Dagger", hit: 5, dmg: "1d4+3 piercing" },            // typed: thrown with Strength
    { name: "Moon Blade", hit: 5, dmg: "2d6+3 slashing" },        // not a kit line at all
    { name: "longsword", hit: 5, dmg: "" },                       // renamed by hand
    { name: "Fire Bolt (spell)", hit: 5, dmg: "1d10 fire" }] });  // a spell line, but this hero has no spellcasting ability
  g.dm({ type: "sheet", sheet: s, owner: "Player one" });
  g.dm({ type: "levelUp" }); // level 5: proficiency +2 -> +3
  const up = g.sheet("hero-001");
  assert.deepEqual(up.attacks.map(x => x.hit), [6, 7, 5, 5, 5, 5, 5]);
  assert.deepEqual(up.attacks.map(x => x.dmg), s.attacks.map(x => x.dmg === "1d10 fire" ? "2d10 fire" : x.dmg), "only the cantrip gains its level 5 die");
  // the hit point maximum was typed higher than the rule gives (41, not 36): the gain is added to it, the extra stays
  assert.deepEqual([up.hpMax, up.hp], [49, 38]);
  // typed ability scores, Armor Class, speed, saves, skills and every text field stay as they were
  for (const k of ["abil", "ac", "speed", "saves", "skills", "features", "inventory", "spellAbil", "name", "race"]) assert.deepEqual(up[k], cleanOf(s)[k], k);
  // a level with the same proficiency bonus touches no attack line
  g.dm({ type: "levelUp" });
  assert.deepEqual(g.sheet("hero-001").attacks.map(x => x.hit), [6, 7, 5, 5, 5, 5, 5]);
});
// the sheet as the server first stored it (cleaned), for comparing untouched fields
function cleanOf(sheet) { const h = game(); h.dm({ type: "sheet", sheet, owner: "Player one" }); return h.sheet(sheet.id); }

test("a spell attack line follows the sheet's spellcasting ability, and a changed score means the line was not as generated", () => {
  const cleric = quick("hero-001", "Hero", "Cleric", { level: 4, cls: "Cleric 4", classes: rows(["cleric", 4]),
    attacks: [{ name: "Mace", hit: 4, dmg: "1d6+2 bludgeoning" }, { name: "Fire Bolt (spell)", hit: 5, dmg: "1d10 fire" }] });
  const before = plain(cleric), after = { ...plain(cleric), level: 5, classes: rows(["cleric", 5]) };
  const r = Legacy.relevel(before, after);
  assert.deepEqual([after.attacks.map(x => x.hit), r.attacks, r.proficiencyFrom, r.proficiency], [[5, 6], 2, 2, 3]);
  // Wisdom raised to 18 by hand, the lines not updated: they no longer equal proficiency + modifier and are left alone
  const raised = { ...plain(cleric), abil: { ...cleric.abil, wis: 18, str: 16 } }, next = { ...plain(raised), level: 5, classes: rows(["cleric", 5]) };
  assert.deepEqual([Legacy.relevel(raised, next).attacks, next.attacks.map(x => x.hit)], [0, [4, 5]]);
});

// ---------- single class and multiclass maths ----------
test("hit points per class: the average of the die plus Constitution for every level gained, at least 1 a level", () => {
  const sheet = (cls, level, con, hpMax, extra) => ({ id: "x", name: "X", cls, level, hp: hpMax, hpMax, hitDice: "", abil: { con }, attacks: [], ...extra });
  const up = (before, classes) => { const after = { ...plain(before), classes, level: classes.reduce((n, c) => n + c.level, 0) }; return [Legacy.relevel(before, after), after]; };
  // one level of each die
  for (const [cls, gain] of [["wizard", 4], ["sorcerer", 4], ["bard", 5], ["cleric", 5], ["druid", 5], ["monk", 5], ["rogue", 5], ["warlock", 5], ["fighter", 6], ["paladin", 6], ["ranger", 6], ["barbarian", 7]]) {
    const [r, after] = up(sheet(cls, 1, 10, 20, { classes: rows([cls, 1]) }), rows([cls, 2]));
    assert.deepEqual([after.hpMax, after.hp, r.hpMaxFrom, r.hpMaxTo], [20 + gain, 20 + gain, 20, 20 + gain], cls);
  }
  // Constitution on every level; a very low score still gives 1 a level
  assert.equal(up(sheet("Fighter 3", 3, 16, 31, { classes: rows(["fighter", 3]) }), rows(["fighter", 6]))[1].hpMax, 31 + 3 * 9);
  assert.equal(up(sheet("Wizard 1", 1, 3, 2, { classes: rows(["wizard", 1]) }), rows(["wizard", 4]))[1].hpMax, 2 + 3 * 1);
  // multiclass: each added level uses its own class's die
  const [r, multi] = up(sheet("Fighter 3", 3, 14, 28, { classes: rows(["fighter", 3]) }), rows(["fighter", 3], ["wizard", 2], ["barbarian", 1]));
  assert.deepEqual([multi.hpMax, r.to, r.proficiency], [28 + 2 * 6 + 9, 6, 3]);
  // the first class changed: level 1 takes the new first class's full die (Fighter 3 -> Wizard 3 / Cleric 2 at Constitution 14)
  const [, swapped] = up(sheet("Fighter 3", 3, 14, 28, { classes: rows(["fighter", 3]) }), rows(["wizard", 3], ["cleric", 2]));
  assert.equal(swapped.hpMax, 28 + (baseMaxHp([..."www"].map(() => ({ classId: "wizard" })).concat([{ classId: "cleric" }, { classId: "cleric" }]), 14) - 28));
  assert.equal(swapped.hpMax, 8 + 6 + 6 + 7 + 7);
  // a hero at 0 hit points gains the maximum, not consciousness
  const [, down] = up({ ...sheet("Fighter 1", 1, 14, 12, { classes: rows(["fighter", 1]) }), hp: 0 }, rows(["fighter", 2]));
  assert.deepEqual([down.hpMax, down.hp], [20, 0]);
});

test("lowering levels takes the same hit points away again and only brings current hit points down to the maximum", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: quick("hero-001", "Hero", "Fighter"), owner: "Player one" });
  for (let i = 0; i < 4; i++) g.dm({ type: "levelUp" });
  assert.deepEqual([g.sheet("hero-001").level, g.sheet("hero-001").hpMax, g.sheet("hero-001").attacks[0].hit], [5, 44, 6]);
  g.player("Player one", { type: "sheetClasses", id: "hero-001", classes: rows(["fighter", 2]) });
  const s = g.sheet("hero-001");
  assert.deepEqual([s.level, s.cls, s.hitDice, s.hpMax, s.hp, s.attacks[0].hit], [2, "Fighter 2", "2d10", 20, 20, 5]);
  assert.equal(g.notes().at(-1).text, "Hero is now level 2: HP 44 → 20, proficiency +2");
  // hurt first: current hit points below the new maximum are not reduced further
  g.dm({ type: "sheetClasses", id: "hero-001", classes: rows(["fighter", 5]) });
  g.dm({ type: "sheetHp", id: "hero-001", mode: "damage", amount: 40 });
  g.dm({ type: "sheetClasses", id: "hero-001", classes: rows(["fighter", 4]) });
  assert.deepEqual([g.sheet("hero-001").hpMax, g.sheet("hero-001").hp], [36, 4]);
  // the maximum never goes below 1, whatever was typed
  g.dm({ type: "sheetPatch", id: "hero-001", patch: { hpMax: 5, hp: 5 } });
  g.dm({ type: "sheetClasses", id: "hero-001", classes: rows(["fighter", 1]) });
  assert.deepEqual([g.sheet("hero-001").hpMax, g.sheet("hero-001").hp], [1, 1]);
});

test("a hand-filled sheet with only class text: the level up reads the text, and says so when it cannot", () => {
  const g = game();
  const base = { level: 3, hp: 20, hpMax: 28, ac: 17, abil: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 8 }, attacks: [{ name: "Longsword", hit: 5, dmg: "1d8+3 slashing" }] };
  g.dm({ type: "sheet", sheet: { id: "hero-001", name: "Old Hand", cls: "Fighter", hitDice: "3d10", ...base }, owner: "Player one" });
  g.dm({ type: "sheet", sheet: { id: "hero-002", name: "Numbered", cls: "Fighter 2 / Wizard 1 (Evocation)", hitDice: "2 hit dice", ...base }, owner: "Player one" });
  g.dm({ type: "sheet", sheet: { id: "hero-003", name: "Hunter", cls: "Blood Hunter", hitDice: "3d10", ...base }, owner: "Player two" });
  g.dm({ type: "sheet", sheet: { id: "hero-004", name: "Mystery", cls: "Shaper of Forms", hitDice: "", ...base }, owner: "Player two" });
  g.dm({ type: "sheet", sheet: { id: "npc-0001", name: "Guide", role: "npc", cls: "Fighter", hitDice: "3d10", ...base } });
  g.dm({ type: "levelUp" });
  // readable text: +6 +2; the hit dice text follows because it still said what level 3 gives; the class text is the player's own
  assert.deepEqual(pick(g.sheet("hero-001")), [4, "Fighter", "4d10", 28, 36]);
  // class text with words of its own beside the classes: only the number of the class that grew moves (the line then still
  // adds up to the hero's level, so the next level reads it too); hit dice text in the player's own words is kept
  assert.deepEqual(pick(g.sheet("hero-002")), [4, "Fighter 3 / Wizard 1 (Evocation)", "2 hit dice", 28, 36]);
  // an unknown class with a plain hit dice line: that die is used
  assert.deepEqual(pick(g.sheet("hero-003")), [4, "Blood Hunter", "3d10", 28, 36]);
  // nothing to go on: the level rises, the hit points are left for the player, and the note says so
  assert.deepEqual(pick(g.sheet("hero-004")), [4, "Shaper of Forms", "", 20, 28]);
  assert.deepEqual(g.notes().map(e => [e.to[0], e.text]), [
    ["Player one", "Old Hand is now level 4: HP 28 → 36, proficiency +2 · Numbered is now level 4: HP 28 → 36, proficiency +2"],
    ["Player two", "Hunter is now level 4: HP 28 → 36, proficiency +2 · Mystery is now level 4: HP not changed (the class is not one the sheet knows: set the maximum by hand), proficiency +2"]]);
  // NPC and monster sheets are not the party
  assert.deepEqual(pick(g.sheet("npc-0001")), [3, "Fighter", "3d10", 20, 28]);
  // a level typed into the Level box is a hand edit: nothing else moves
  g.player("Player one", { type: "sheetPatch", id: "hero-001", patch: { level: 9 } });
  assert.deepEqual(pick(g.sheet("hero-001")), [9, "Fighter", "4d10", 28, 36]);
});
const pick = s => [s.level, s.cls, s.hitDice, s.hp, s.hpMax];

test("Edit classes on old class text: the classes are set, the old text is kept, hit points move only with the level", () => {
  const g = game();
  const base = { hp: 30, hpMax: 30, hitDice: "4d10", abil: { str: 16, dex: 12, con: 12, int: 10, wis: 10, cha: 8 }, features: "Second Wind" };
  g.dm({ type: "sheet", sheet: { id: "hero-001", name: "Hero", cls: "Fighter 2 / Wizard 2 (Evocation)", level: 4, ...base }, owner: "Player one" });
  g.dm({ type: "sheet", sheet: { id: "hero-002", name: "Custom", cls: "Custom Fighter", level: 4, ...base }, owner: "Player one" });
  // the same classes and level, now as a list: nothing about the hit points changes
  g.player("Player one", { type: "sheetClasses", id: "hero-001", classes: rows(["fighter", 2], ["wizard", 2]), text: { field: "features", value: "Second Wind\nClass notes: Fighter 2 / Wizard 2 (Evocation)" } });
  const s = g.sheet("hero-001");
  assert.deepEqual([s.cls, s.level, s.hitDice, s.hp, s.hpMax, s.features], ["Fighter 2 / Wizard 2", 4, "2d10 + 2d6", 30, 30, "Second Wind\nClass notes: Fighter 2 / Wizard 2 (Evocation)"]);
  assert.equal(g.notes().at(-1).text, "Hero is now level 4: HP 30 → 30, proficiency +2");
  // text that could not be read, same level: hit points are the player's own and stay
  g.player("Player one", { type: "sheetClasses", id: "hero-002", classes: rows(["fighter", 4]) });
  assert.deepEqual(pick(g.sheet("hero-002")), [4, "Fighter 4", "4d10", 30, 30]);
  // and one more level then counts as a level of the class now chosen
  g.player("Player one", { type: "sheetClasses", id: "hero-002", classes: rows(["fighter", 5]) });
  assert.deepEqual(pick(g.sheet("hero-002")), [5, "Fighter 5", "5d10", 37, 37]);
  // text only goes into Features or Notes; a list with no class chosen changes nothing; over 20 is refused
  const before = g.sheet("hero-002");
  g.player("Player one", { type: "sheetClasses", id: "hero-002", classes: rows(["fighter", 5]), text: { field: "owner", value: "Mallory" } });
  assert.equal(g.sheet("hero-002").owner, "Player one");
  g.player("Player one", { type: "sheetClasses", id: "hero-002", classes: [{ classId: "", level: 5 }] });
  assert.deepEqual(g.sheet("hero-002"), { ...before, rev: before.rev + 1 });
  assert.throws(() => g.player("Player one", { type: "sheetClasses", id: "hero-002", classes: rows(["fighter", 12], ["wizard", 9]) }), /cannot exceed 20/);
  assert.throws(() => g.player("Player one", { type: "sheetClasses", id: "nobody-here", classes: rows(["fighter", 1]) }), /no longer in the game/);
  assert.deepEqual(g.sheet("hero-002"), { ...before, rev: before.rev + 1 });
});

// ---------- sheets with a build ----------
const fighter = extra => ({ version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } }, backgroundId: "acolyte", background: { languages: ["Dwarvish", "Giant"] },
  baseAbilities: { str: 15, dex: 13, con: 14, int: 10, wis: 12, cha: 8 }, advancement: [{ classId: "fighter" }],
  choices: { skills: { fighter: ["Athletics", "Perception"] }, options: { fighter: { "fighting-style": ["defense"] } } },
  equipment: ["chain-mail", "shield", "longsword"], ...extra });

test("a built hero levels up in its build, keeps its play state, and gets the same note", () => {
  const g = game();
  g.player("Player one", { type: "sheet", sheet: { id: "built-001", name: "Built", hp: 999, build: fighter() } });
  g.dm({ type: "sheetHp", id: "built-001", mode: "damage", amount: 5 });
  g.dm({ type: "levelUp" });
  const s = g.sheet("built-001");
  assert.deepEqual([s.level, s.build.advancement.length, s.cls, s.hpMax, s.hp], [2, 2, "Fighter 2", 20, 7], "the level is in build.advancement; hit points are not refilled");
  assert.equal(s.hpMax, deriveSheet(s.build, catalogs).hp.max);
  assert.deepEqual(g.notes().at(-1), { sys: true, to: ["Player one"], levelNote: true, text: "Built is now level 2: HP 12 → 20, proficiency +2" });
  assert.equal(g.secret().at(-1), "🔒 Built is now level 2: HP 12 → 20, proficiency +2");
  for (let i = 0; i < 3; i++) g.dm({ type: "levelUp" });
  const five = g.sheet("built-001");
  assert.deepEqual([five.level, five.hpMax, g.notes().at(-1).text], [5, 44, "Built is now level 5: HP 36 → 44, proficiency +3"]);
  assert.equal(five.attacks.find(a => /Longsword/.test(a.name)).hit, 6, "derived: Strength 16 (a human's 15 + 1) and proficiency +3");
});

test("the class editor on a built sheet writes the class levels into the build", () => {
  const g = game();
  const build = fighter({ advancement: [{ classId: "fighter" }, { classId: "fighter", hpRoll: 9 }, { classId: "fighter", hpRoll: 3 }], subclasses: { fighter: "champion" } });
  g.player("Player one", { type: "sheet", sheet: { id: "built-001", name: "Built", hp: 999, build } });
  assert.deepEqual([g.sheet("built-001").level, g.sheet("built-001").hpMax], [3, 12 + 11 + 5]);
  g.dm({ type: "sheetHp", id: "built-001", mode: "damage", amount: 6 });
  g.player("Player one", { type: "sheetClasses", id: "built-001", classes: rows(["fighter", 2], ["rogue", 2]) });
  const s = g.sheet("built-001");
  assert.deepEqual(s.build.advancement, [{ classId: "fighter" }, { classId: "fighter", hpRoll: 9 }, { classId: "rogue" }, { classId: "rogue" }], "kept levels keep their rolls; the last level gained goes first");
  assert.deepEqual([s.level, s.cls, s.classes, s.hpMax, s.hp, s.owner, s.room], [4, "Fighter 2 / Rogue 2", rows(["fighter", 2], ["rogue", 2]), 12 + 11 + 7 + 7, 22, "Player one", "/hall"]);
  assert.equal(s.hpMax, deriveSheet(s.build, catalogs).hp.max);
  assert.equal(g.notes().at(-1).text, "Built is now level 4: HP 28 → 37, proficiency +2");
  // a class that goes takes its subclass and picks with it; a new first class takes the full die
  g.player("Player one", { type: "sheetClasses", id: "built-001", classes: rows(["rogue", 3]) });
  const r = g.sheet("built-001");
  assert.deepEqual([r.build.advancement, r.build.subclasses || {}, (r.build.choices.skills || {}).fighter, r.cls, r.hp], [[{ classId: "rogue" }, { classId: "rogue" }, { classId: "rogue" }], {}, undefined, "Rogue 3", 22]);
  for (const bad of [[], rows(["fighter", 0]), rows(["fighter", 1], ["fighter", 2]), rows(["fighter", 21]), rows(["artificer", 2]), [null]])
    assert.throws(() => g.player("Player one", { type: "sheetClasses", id: "built-001", classes: bad }), JSON.stringify(bad));
  assert.deepEqual(g.sheet("built-001"), r, "a refused list stores nothing");
  // the helper leaves the build it is given alone
  const before = plain(build); BuildSheet.setClassLevels(build, rows(["wizard", 1]));
  assert.deepEqual(build, before);
});

test("a builder save that changes the level of a built sheet reports it; any other save says nothing", () => {
  const g = game();
  g.player("Player one", { type: "sheet", sheet: { id: "built-001", name: "Built", hp: 999, build: fighter() } });
  assert.equal(g.notes().length, 0, "a new character is not a level change");
  const s = g.sheet("built-001");
  g.player("Player one", { type: "sheet", sheet: { ...s, build: { ...s.build, advancement: [{ classId: "fighter" }, { classId: "fighter" }, { classId: "wizard" }] } } });
  assert.equal(g.notes().at(-1).text, "Built is now level 3: HP 12 → 26, proficiency +2");
  g.player("Player one", { type: "sheet", sheet: { ...g.sheet("built-001"), notes: "same level" } });
  g.player("Player one", { type: "sheetPatch", id: "built-001", patch: { "override.hpMax": 40 } });
  assert.equal(g.notes().length, 1);
});

test("on a built sheet Edit classes opens the builder at its class step, and the legacy dialog sends only the class list", () => {
  const builder = read("client/builder.js"), sheetJs = read("client/sheet.js");
  assert.match(builder, /if \(t\.id === "editClasses" && s\.build\) \{[^}]*open\(s, \{ step: "class" \}\); return true; \}/);
  assert.match(builder, /step: opts\.step \|\| "race"/);
  assert.doesNotMatch(builder, /querySelectorAll\("#editClasses/, "the button is no longer taken off a built sheet");
  assert.ok(sheetJs.indexOf("Builder.sheetClick(t, s)") < sheetJs.indexOf('if (t.id === "editClasses") return editHeroClasses(s);'), "the builder gets the click first");
  const dialog = sheetJs.slice(sheetJs.indexOf("function editHeroClasses"), sheetJs.indexOf("function setPath"));
  assert.match(dialog, /send\(\{ type: "sheetClasses", id: s\.id, classes: rows, /);
  assert.doesNotMatch(dialog, /type: "sheet",/);
  assert.equal([...sheetJs.matchAll(/type: "sheet", sheet\b/g)].length, 1, "the sheet screen sends a whole sheet only for New (quick)");
  // the player's screen shows the note as a pop-up
  assert.match(read("client/player.js"), /m\.levelNote && m\.sys\) toast\(m\.text, "good"\)/);
});

// ---------- a quick-made hero is whole from the start, and an older one is put right ----------
test("the server keeps what a new quick hero's kit chose at level 1, and a sheet saved again keeps the stored choices", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: quick("hero-00a", "Test Hero A", "Fighter"), owner: "Player one" });
  g.dm({ type: "sheet", sheet: quick("hero-00b", "Test Hero B", "Sorcerer", { casting: { auto: true } }), owner: "Player two" });
  const a = g.sheet("hero-00a"), b = g.sheet("hero-00b");
  assert.deepEqual(a.growth, { options: { fighter: { "fighting-style": ["defense"] } } });
  assert.deepEqual([a.race, a.ac, a.skills], ["Human", 19, { Athletics: 1, Perception: 1, Insight: 1, Religion: 1 }]);
  assert.deepEqual(b.growth, { subclasses: { sorcerer: "draconic-bloodline" }, options: { sorcerer: { "dragon-ancestor": ["red"] } } });
  // the page sends the whole sheet again when a box is typed in: the choices are the stored ones, whatever it sends
  g.player("Player one", { type: "sheet", sheet: { ...a, notes: "typed", growth: { options: { fighter: { "fighting-style": ["archery", "dueling"] } } } } });
  assert.deepEqual(g.sheet("hero-00a").growth, a.growth);
  // an NPC and a sheet with a build take none
  g.dm({ type: "sheet", sheet: { ...quick("npc-0001", "Guard", "Fighter"), role: "npc" } });
  assert.equal(g.sheet("npc-0001").growth, undefined);
  // the DM's "+1 level to all" keeps every row in step with the new kit numbers
  for (let i = 0; i < 4; i++) g.dm({ type: "levelUp" });
  assert.deepEqual(g.sheet("hero-00a").attacks, [{ name: "Longsword", hit: 6, dmg: "1d8+3 slashing" }]);
});

test("a saved game's quick heroes are put right when it is loaded: the stale damage modifier and the skills never picked", () => {
  assert.match(server, /function healSheet\(sh\) \{[\s\S]{0,900}require\("\.\/engine\/legacy-level\.js"\)\.repair\(sh\);/, "healSheet (every stored sheet, at start and when a game is loaded) runs the repair");
  const old = { id: "hero-old1", name: "Test Hero", cls: "Rogue 8", classes: rows(["rogue", 8]), level: 8, hp: 51, hpMax: 51, ac: 15, abil: { str: 8, dex: 19, con: 13, int: 12, wis: 10, cha: 14 }, skills: {},
    features: "Rogue: Sneaky and clever.\nTo finish your hero: pick 4 skills you are good at (tap the dot next to a skill).\nRogue 2:\nCunning Action",
    attacks: [{ name: "Rapier", hit: 7, dmg: "1d8+2 piercing" }, { name: "Shortbow", hit: 7, dmg: "1d6+2 piercing" }, { name: "Sneak Attack", hit: 0, dmg: "4d6" }, { name: "Rapier", hit: 9, dmg: "1d8+2 piercing" }] };
  const sheet = plain(old), said = Legacy.repair(sheet);
  assert.deepEqual(sheet.attacks, [{ name: "Rapier", hit: 7, dmg: "1d8+4 piercing" }, { name: "Shortbow", hit: 7, dmg: "1d6+4 piercing" }, { name: "Sneak Attack", hit: 0, dmg: "4d6" }, { name: "Rapier", hit: 9, dmg: "1d8+2 piercing" }],
    "the two kit lines the game keeps get Dexterity 19's +4; the sneak attack and the rapier with a typed bonus are as they were");
  assert.deepEqual(sheet.skills, { Stealth: 1, Perception: 1, Acrobatics: 1, "Sleight of Hand": 1, Insight: 1, Religion: 1 });
  assert.equal(sheet.features, "Rogue: Sneaky and clever.\n" + Legacy.SKILLS_DONE + "\nRogue 2:\nCunning Action");
  assert.equal(said.length, 3);
  for (const k of ["id", "name", "cls", "classes", "level", "hp", "hpMax", "ac", "abil"]) assert.deepEqual(sheet[k], old[k], k);
  // a damage modifier above the ability's (typed on purpose) and a hero whose player filled the sheet by hand are not touched
  for (const typed of [{ ...plain(old), features: "Typed.", skills: { Stealth: 1 }, attacks: [{ name: "Rapier", hit: 7, dmg: "1d8+6 piercing" }, { name: "Rapier", hit: 7, dmg: "2d8+2 piercing" }, { name: "Vorpal Rapier", hit: 7, dmg: "1d8+2 piercing" }] },
    { ...plain(old), role: "monster" }]) { const before = JSON.stringify(typed); assert.deepEqual(Legacy.repair(typed), []); assert.equal(JSON.stringify(typed), before); }
});

// ---- the one-time repair of an old quick-made hero: only a sheet that still has the old maker's "To finish your hero" line
const TODO = "To finish your hero: pick 4 skills you are good at (tap the dot next to a skill).";
const oldQuick = (cls, level, more) => ({ name: "Hero", cls: cls + " " + level, classes: [{ classId: cls.toLowerCase(), level }], level, abil: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, skills: { Stealth: 1 },
  features: cls + ": a hero.\n" + TODO + "\n" + cls + " 2:\nA feature", ...more });
test("an old quick hero is put right once: damage, Armor Class and cantrip dice; then the sheet is its player's", () => {
  const rogue = oldQuick("Rogue", 12, { ac: 13, abil: { str: 9, dex: 20, con: 14, int: 13, wis: 11, cha: 15 }, attacks: [{ name: "Rapier", hit: 9, dmg: "1d8+2 piercing" }, { name: "Shortbow", hit: 9, dmg: "1d6+2 piercing" }] });
  const done = Legacy.repair(rogue);
  assert.deepEqual([rogue.ac, rogue.attacks.map(x => x.dmg), rogue.repaired], [16, ["1d8+5 piercing", "1d6+5 piercing"], 1]);
  assert.ok(done.includes("Armor Class 13 → 16"), done.join("; "));
  assert.doesNotMatch(rogue.features, /To finish your hero/);
  // the player now types other numbers: nothing is ever changed again, even if the old line is typed back
  Object.assign(rogue, { ac: 13, features: rogue.features + "\n" + TODO }); rogue.attacks[0].dmg = "1d8 piercing";
  assert.deepEqual(Legacy.repair(rogue), []);
  assert.deepEqual([rogue.ac, rogue.attacks[0].dmg], [13, "1d8 piercing"]);
  const ac = (cls, level, abil, had, growth) => { const s = oldQuick(cls, level, { ac: had, abil: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10, ...abil }, attacks: [{ name: "Dagger", hit: 0, dmg: "1d4 piercing" }], ...(growth ? { growth } : {}) }); Legacy.repair(s); return s.ac; };
  assert.equal(ac("Monk", 12, { dex: 20, wis: 15 }, 14), 17, "Dexterity 20 and Wisdom 15, no armour");
  assert.equal(ac("Fighter", 12, {}, 18, { options: { fighter: { "fighting-style": ["defense"] } } }), 19, "chain mail, shield and the Defense style");
  assert.equal(ac("Fighter", 12, {}, 18, {}), 18);
  assert.equal(ac("Sorcerer", 5, { dex: 14 }, 11, { subclasses: { sorcerer: "draconic-bloodline" } }), 15, "Draconic Resilience: 13 + Dexterity");
  assert.equal(ac("Rogue", 12, { dex: 20 }, 19), 19, "better armour typed on the sheet is kept");
  const caster = oldQuick("Wizard", 5, { spellAbil: "int", attacks: [{ name: "Fire Bolt (spell)", hit: 5, dmg: "1d10 fire" }, { name: "Fire Bolt (both targets)", hit: 5, dmg: "2d10 fire" }, { name: "Guiding Bolt", hit: 5, dmg: "4d6 radiant" }] });
  Legacy.repair(caster);
  assert.deepEqual(caster.attacks.map(x => x.dmg), ["2d10 fire", "2d10 fire", "4d6 radiant"], "the maker's own cantrip row follows the level");
  const twice = oldQuick("Wizard", 3, { attacks: [{ name: "Fire Bolt (both targets)", hit: 5, dmg: "2d10 fire" }] }); Legacy.repair(twice);
  assert.equal(twice.attacks[0].dmg, "2d10 fire", "a row with a note of its own in brackets was typed by the player");
});
test("a hand-filled hero is never touched: other armour, an off-hand blade, a spell row typed with other dice", () => {
  const base = { str: 10, dex: 14, con: 12, int: 10, wis: 14, cha: 10 }, hand = (cls, level, ac, attacks, abil = {}, more = {}) => ({ name: "Hero", cls: cls + " " + level, classes: [{ classId: cls.toLowerCase(), level }], level, ac, abil: { ...base, ...abil }, skills: { Insight: 1 }, features: "Typed by hand", attacks, ...more });
  const sheets = [
    hand("Cleric", 3, 15, [{ name: "Mace", hit: 4, dmg: "1d6+2 bludgeoning" }], { str: 14 }),                    // a chain shirt, no shield
    hand("Druid", 2, 13, [{ name: "Scimitar", hit: 4, dmg: "1d6+2 slashing" }]),
    hand("Ranger", 4, 14, [{ name: "Longbow", hit: 4, dmg: "1d8+2 piercing" }]),                                  // hide armour
    hand("Rogue", 2, 13, [{ name: "Rapier", hit: 5, dmg: "1d8+3 piercing" }, { name: "Dagger", hit: 5, dmg: "1d4 piercing" }], { dex: 16 }), // armour off; an off-hand dagger
    hand("Barbarian", 5, 14, [{ name: "Greataxe", hit: 6, dmg: "1d12+3 slashing" }], { str: 16, con: 14 }),
    hand("Fighter", 4, 18, [{ name: "Longsword", hit: 5, dmg: "1d8+3 slashing" }], { str: 16 }, { growth: { options: { fighter: { "fighting-style": ["defense"] } } } }), // the shield put down
    hand("Wizard", 3, 12, [{ name: "Fire Bolt (both targets)", hit: 5, dmg: "2d10 fire" }, { name: "Fire Bolt", hit: 5, dmg: "3d10 fire" }], { int: 16 }, { spellAbil: "int" }),
  ];
  for (const s of sheets) { const before = plain(s); assert.deepEqual(Legacy.repair(s), [], s.cls); assert.deepEqual(plain(s), before, s.cls + " is exactly as typed"); }
  const built = { level: 4, build: {}, features: TODO, attacks: [{ name: "Fire Bolt", hit: 5, dmg: "2d10 fire" }] }; Legacy.repair(built); assert.equal(built.attacks[0].dmg, "2d10 fire", "a builder's hero is derived, not repaired");
});
