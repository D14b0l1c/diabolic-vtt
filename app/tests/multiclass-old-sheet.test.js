"use strict";
// Run from repository root: node --test app/tests/multiclass-old-sheet.test.js
// Opening the class editor on an old sheet (class text and a level, no class list) must read that text,
// and must never fall back to a class nobody chose.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const crypto = require("node:crypto");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const load = () => require("../client/class-text.js");
const { CLASSES } = require("../engine/character-build");
const NAMES = CLASSES.map(c => c[0].toUpperCase() + c.slice(1));
const server = read("server.js");
const { cleanSheet } = vm.runInNewContext(
  server.slice(server.indexOf("const num ="), server.indexOf("const CONDS =")) + "\n({ cleanSheet })",
  { crypto, state: { sheets: [], campaign: {} }, require: p => require(path.resolve(__dirname, "..", p)) }
);
const plain = v => JSON.parse(JSON.stringify(v));
const old = (cls, level, more) => ({ id: "hero123", name: "Hero", cls, level, hitDice: "4d10", hp: 30, hpMax: 30, ...more });
const rows = (...pairs) => pairs.map(([classId, level]) => ({ classId, level }));
const unchosen = level => [{ classId: "", level }];

test("class text with two classes pre-fills both rows", () => {
  const { editorRows } = load();
  assert.deepEqual(editorRows(old("Fighter 2 / Wizard 2 (Evocation)", 4), NAMES), rows(["fighter", 2], ["wizard", 2]));
  assert.deepEqual(editorRows(old("Cleric 2 (Life) / Druid 2 (Moon)", 4), NAMES), rows(["cleric", 2], ["druid", 2]));
});
test("single class text takes its number, or the sheet level when it has none", () => {
  const { editorRows } = load();
  assert.deepEqual(editorRows(old("Barbarian 4 (Berserker)", 4), NAMES), rows(["barbarian", 4]));
  assert.deepEqual(editorRows(old("Barbarian", 4), NAMES), rows(["barbarian", 4]));
  assert.deepEqual(editorRows(old("Wizard (Evocation)", 7), NAMES), rows(["wizard", 7]));
});
test("reading ignores case, extra spaces and either separator", () => {
  const { parse } = load();
  assert.deepEqual(parse("  fIGHTER   2  ,  wizard 2 ( evocation ) ", 4, NAMES), rows(["fighter", 2], ["wizard", 2]));
  assert.deepEqual(parse("ROGUE 3/bard 1 , Monk 1", 5, NAMES), rows(["rogue", 3], ["bard", 1], ["monk", 1]));
  assert.deepEqual(parse("Paladin 2 (Devotion, oath sworn) / Sorcerer 3", 5, NAMES), rows(["paladin", 2], ["sorcerer", 3]));
  assert.deepEqual(parse("Fighter 2 /", "2", NAMES), rows(["fighter", 2]));
});
test("text that cannot be read with confidence leaves the class unchosen", () => {
  const { editorRows, parse, ready } = load();
  const cases = [
    ["Custom Fighter", 7], ["Blood Hunter 4", 4], ["Artificer 4", 4], ["", 4], [undefined, 4], ["   ", 4], ["(Evocation)", 4],
    ["Fighter 2 / Wizard 2", 5], ["Fighter 3", 4], ["Fighter / Wizard", 4], ["Fighter 2 / Wizard", 4], ["Fighter 2 / Fighter 2", 4],
    ["Fighter 0 / Wizard 4", 4], ["Fighter 2 Wizard 2", 4], ["Fighter 2 (Champion", 2], ["constructor", 1], ["Fighter 2.5", 2],
  ];
  for (const [text, level] of cases) {
    assert.equal(parse(text, level, NAMES), null, JSON.stringify(text));
    const r = editorRows(old(text, level), NAMES);
    assert.deepEqual(r, unchosen(level), JSON.stringify(text));
    assert.equal(ready(r, NAMES), false);
    assert.equal(r.some(x => x.classId === "barbarian"), false);
  }
  assert.deepEqual(editorRows(old("Fighter", 0), NAMES), unchosen(1));
  assert.deepEqual(editorRows({}, NAMES), unchosen(1));
});
test("saving is only possible once every row names a class", () => {
  const { ready } = load();
  assert.equal(ready(rows(["fighter", 2], ["", 1]), NAMES), false);
  assert.equal(ready(rows(["notaclass", 2]), NAMES), false);
  assert.equal(ready([], NAMES), false);
  assert.equal(ready(rows(["fighter", 2], ["wizard", 1]), NAMES), true);
  // the server also treats a list with no chosen class as no change at all
  const before = cleanSheet(old("Custom Fighter", 7));
  assert.deepEqual(plain(cleanSheet({ ...plain(before), classes: unchosen(7) })), plain(before));
});
test("a sheet that already has a class list opens with a copy of it", () => {
  const { editorRows } = load();
  const sheet = old("Fighter 3 / Wizard 1", 4, { classes: rows(["fighter", 3], ["wizard", 1]) });
  const r = editorRows(sheet, NAMES);
  assert.deepEqual(r, sheet.classes);
  r[0].level = 9;
  assert.equal(sheet.classes[0].level, 3);
});
test("opening the editor never changes the sheet", () => {
  const { editorRows, keepText } = load();
  for (const text of ["Fighter 2 / Wizard 2 (Evocation)", "Custom Fighter", ""]) {
    const sheet = Object.freeze(old(text, 4, { features: "Second Wind" })), copy = plain(sheet);
    keepText(sheet, editorRows(sheet, NAMES), NAMES);
    assert.deepEqual(plain(sheet), copy);
  }
});
test("subclass notes survive the save as a class note on the sheet", () => {
  const { editorRows, keepText, label } = load();
  const sheet = old("Fighter 2 / Wizard 2 (Evocation)", 4, { features: "Second Wind\n" });
  const r = editorRows(sheet, NAMES), keep = keepText(sheet, r, NAMES);
  assert.deepEqual(keep, { field: "features", value: "Second Wind\nClass notes: Fighter 2 / Wizard 2 (Evocation)" });
  const saved = cleanSheet({ ...sheet, [keep.field]: keep.value, classes: r });
  assert.equal(saved.cls, "Fighter 2 / Wizard 2");
  assert.equal(saved.cls, label(r, NAMES));
  assert.equal(saved.level, 4);
  assert.match(saved.features, /\(Evocation\)/);
  // editing the list again later adds nothing more
  assert.deepEqual(keepText(plain(saved), plain(saved.classes), NAMES), {});
  assert.deepEqual(keepText({ ...sheet, features: keep.value }, r, NAMES), {});
});
test("a custom class name the reader gave up on is kept too", () => {
  const { keepText } = load();
  assert.deepEqual(keepText(old("Custom Fighter", 7), rows(["fighter", 7]), NAMES), { field: "features", value: "Class notes: Custom Fighter" });
});
test("plain class text that the list already says adds no note", () => {
  const { keepText } = load();
  assert.deepEqual(keepText(old("Barbarian", 4), rows(["barbarian", 4]), NAMES), {});
  assert.deepEqual(keepText(old(" fighter 2 /  wizard 2 ", 4), rows(["fighter", 2], ["wizard", 2]), NAMES), {});
  assert.deepEqual(keepText(old("", 4), rows(["fighter", 4]), NAMES), {});
});
test("the note goes to another field, or is refused, rather than cut off", () => {
  const { keepText } = load();
  const full = "x".repeat(6000), r = rows(["barbarian", 4]);
  assert.deepEqual(keepText(old("Barbarian 4 (Berserker)", 4, { features: full, notes: "Bonds" }), r, NAMES),
    { field: "notes", value: "Bonds\nClass notes: Barbarian 4 (Berserker)" });
  assert.equal(keepText(old("Barbarian 4 (Berserker)", 4, { features: full, notes: full }), r, NAMES), null);
});
test("the sheet editor is wired to the reader and has no default class", () => {
  const sheet = read("client/sheet.js"), html = read("client/index.html");
  const body = sheet.slice(sheet.indexOf("function editHeroClasses"), sheet.indexOf("function setPath"));
  assert.match(body, /ClassText\.editorRows\(s, names\)/);
  assert.match(body, /ClassText\.ready\(rows, names\)/);
  assert.match(body, /ClassText\.keepText\(cur, rows, names\)/);
  assert.doesNotMatch(body, /names\[0\]/);
  assert.match(html, /<script src="class-text\.js"><\/script>/);
  assert.ok(html.indexOf("class-text.js") > 0);
  // the names the editor passes in are the class catalog
  const player = read("client/player.js");
  const kits = vm.runInNewContext("(" + player.slice(player.indexOf("{", player.indexOf("const KITS =")), player.indexOf("\n};", player.indexOf("const KITS =")) + 2) + ")");
  assert.deepEqual(Object.keys(kits).map(k => k.toLowerCase()).sort(), [...CLASSES].sort());
});
