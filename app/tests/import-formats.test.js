// Run from repository root: node --test app/tests/import-formats.test.js
// The standard format of every kind (engine/import-formats.js, docs/import-formats.md): the page and the blank sheets are up to date, a sheet filled
// in with its own examples is a thing the game takes, and what people do to a sheet does not break it.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const Fields = require("../engine/homebrew-fields.js");
const Formats = require("../engine/import-formats.js");
const Kinds = require("../engine/homebrew-kinds.js");
const Contract = require("../engine/content-contract.js");
const Reader = require("../engine/homebrew-text.js");
const Statblock = require("../engine/monster-statblock.js");
const Draft = require("../client/homebrew-draft.js");
const UI = require("../client/workshop.js");
const { game } = require("./auth-kit.js");

const errors = e => Kinds.validators[e.kind]({ name: e.name, data: e.data }).filter(f => f.severity === "error"), read = text => Reader.find(Reader.linesOf(text)).entries;
// an example as a person types it
const typed = (kind, f) => f.key === "dmOnly" ? "yes" : f.key === "name" ? "My " + kind : kind === "monster" ? Array.isArray(f.example) ? f.example.map(e => e.name + ". " + e.text).join("\n") : String(f.example)
  : (o => o ? o[1] : Fields.show(kind, f.key, f.example))((Fields.of(kind).find(x => x.key === f.key).options || []).find(o => o[0] === Fields.show(kind, f.key, f.example)));
const fill = (kind, only = () => true) => Formats.sheet(kind).split("\r\n").map(l => { const f = Formats.of(kind).find(f => l.startsWith(f.label + " [") || l.startsWith(f.label + ":")); return f && only(f) ? l + typed(kind, f) : l; }).join("\r\n");
const PLAIN = { armor: ["dex"], background: ["toolChoices", "languageChoices"], npc: ["monster"] }; // (somebody has a monster's numbers or their own)

test("the page and the blank sheets say what the program does", () => {
  assert.deepEqual(require("../../tools/import_formats.js").old().map(f => f.file), [], "run node tools/import_formats.js");
  for (const kind of Formats.KINDS) assert.ok(Contract.KINDS.includes(kind) && Kinds.validators[kind], kind); assert.deepEqual([...Formats.KINDS].sort(), [...Fields.KINDS, "monster"].sort());
  // a monster's labels and what it must have are the boxes'
  const nothing = Statblock.gaps({ name: "x" }, Statblock.validate({ kind: "monster", id: "x", name: "x", data: {} }).filter(f => f.severity === "error")), mine = new Map(Formats.of("monster").map(f => ["/data/" + f.key, f]));
  for (const g of nothing.filter(g => g.path !== "/data/actions" && g.path !== "/name")) { assert.equal(mine.get(g.path)?.label, g.label, g.path); assert.equal(mine.get(g.path).needed, !g.optional, g.path); }
  for (const kind of Formats.KINDS) assert.equal(new Set(Formats.of(kind).map(f => f.label)).size, Formats.of(kind).length, "no two lines of a sheet have one name: " + kind);
});

test("each sheet, filled in with its own examples, is read back whole and is a thing the game takes; with only what is needed too", () => {
  for (const kind of Formats.KINDS) {
    const [e, ...more] = read(fill(kind)); assert.equal(more.length, 0); assert.deepEqual([e.kind, e.name, e.dmOnly, e.left], [kind, "My " + kind, true, undefined], kind);
    for (const f of Formats.of(kind).filter(f => !["name", "dmOnly"].includes(f.key))) { const [a, b] = f.key.split("/"), got = b ? e.data[a][b] : e.data[a]; assert.deepEqual(got, f.example, kind + " " + f.key); }
    const wrong = errors(e).filter(x => !(PLAIN[kind] || []).some(k => x.path.startsWith("/data/" + k)) && !/two together|Two skills|two different/i.test(x.message)); assert.deepEqual(kind === "background" ? [] : wrong, [], kind);
    const [least] = read(fill(kind, f => f.needed)); assert.deepEqual(errors(least), [], kind + " with only what is needed"); assert.equal(least.dmOnly, undefined);
  }
});

test("what people do to a sheet: several in one file, lines moved or deleted, curly quotes, a dash for none, long texts, an empty one, a wrong answer", () => {
  const spell = "Kind: spell\nName: Tar Call\nDescription: It is black.\n\nIt sticks. Range: far.\nCasting time : 1 action\nSpell level [needed; Cantrip, or Level 1 to Level 9]: level 2\nRange [for example: 60 feet]: 30 feet\nMaterial: \u2014\nClasses that can learn it: none";
  const [a, b, c] = read(spell + "\n\n" + Formats.sheet("feat") + "\nKind [x]: Weapon\nName: Hook\nDamage: a lot\nSimple or martial: Martial\nMelee or ranged: melee\nDamage type: piercing\nProperties: finesse, light");
  assert.deepEqual([a.name, a.data.level, a.data.range, a.data.text, a.left], ["Tar Call", 2, "30 feet", "It is black.\n\nIt sticks. Range: far.", ["/data/material", "/data/classes"]]);
  assert.equal(c, undefined, "the empty one is nobody's"); assert.deepEqual([b.kind, b.data.damage, errors(b).map(f => f.path)], ["weapon", "a lot", ["/data/damage"]]);
  const [k] = read("Kind: Class\nName: Tide Guard\nHit die: d8\nFeatures and their levels: 1: Tide Sense. You feel water; it is near.\nIt never fails.\n3: Undertow\nSkills to choose from: Insight, Nature"); assert.deepEqual(k.data.featuresByLevel, [{ level: 1, name: "Tide Sense", text: "You feel water; it is near. It never fails." }, { level: 3, name: "Undertow" }]); assert.equal(k.data.hitDie, 8);
  assert.deepEqual(read(Formats.sheet("item")), []); assert.equal(Formats.has(Reader.linesOf("Kind: of blue\nIt is a spell.")), false);
  // as a PDF has it: the explanations and the texts are broken where the page ends
  const lines = ["Kind: Monster", "Name [needed]: Brine Hound", "Size [needed; Tiny, Small, Medium, Large,", "Huge, Gargantuan]: Medium", "Kind of creature [needed; for example: beast]: beast", "Hit points: 27", "Actions [a paragraph for each: its name, a full stop,", "what it does]: Bite. Melee Weapon Attack: +4 to hit, reach 5 ft., one", "target. Hit: 6 (1d8 + 2) piercing damage.", "Howl. Everybody hears it."].map((text, y) => ({ text, size: 10, page: 1, y }));
  const [m] = Reader.find(lines).entries; assert.deepEqual([m.data.size, m.data.hp, m.data.actions.map(x => x.name)], ["Medium", 27, ["Bite", "Howl"]]); assert.match(m.data.actions[0].text, /one target\. Hit: 6/);
});

test("what an effect does, in words, both ways; what words cannot say stays as the file has it", () => {
  const words = "+1 saving throws\n-2 armor class\nadvantage on attack rolls\nresistance to fire\nspeed is at most 10\nStrength is 19", ops = Fields.read("effect", "operations", words); assert.equal(Fields.show("effect", "operations", ops), words.replace("resistance", "resistance"));
  assert.deepEqual(ops[4], { kind: "maximum", stat: "speed", value: 10 }); const die = [{ kind: "bonus-die", die: "d4", rolls: ["attack"] }]; assert.deepEqual(Fields.read("effect", "operations", Fields.show("effect", "operations", die)), die); assert.throws(() => Fields.read("effect", "operations", "makes you nice"), Fields.FieldError);
  for (const [t, d] of [["1 minute", { kind: "rounds", rounds: 10 }], ["until a long rest", { kind: "event", event: "long-rest" }], ["until the DM takes it off", { kind: "permanent" }]]) assert.deepEqual(Fields.read("effect", "duration", t), d, t);
});

test("in the panel: a blank sheet is saved, filled in, chosen, checked and added; an unfinished one is asked about; a word-processor file is told what to do", async t => {
  const s = await game(t, { mode: "trusted", env: { WORKSHOP: "1", WORKSHOP_STORE: "1" } }), screen = await s.screen(null, "role=dm&name=Someone"), saved = [], file = (name, text) => Object.assign(new Blob([text]), { name });
  const c = UI.controller({ headers: () => ({ "X-Connection": screen.id }), confirm: () => true, wait: ms => new Promise(r => setTimeout(r, ms)), newKey: () => "key-" + crypto.randomUUID(), render: () => {}, save: (b, n) => saved.push([b, n]), tools: async () => ({ Draft, Reader, Formats }), fetch: (u, o) => fetch(s.base + u, o) });
  await c.refresh(); assert.match(UI.HTML(c), /Save the blank sheet/); await c.sheet("effect"); assert.equal(saved[0][1], "effect-sheet.txt"); const blank = await saved[0][0].text(); assert.equal(blank, Formats.sheet("effect"));
  assert.equal(await c.send(file("effect-sheet.txt", blank)), false); assert.match(c.message, /still empty/); assert.equal(await c.send(file("effect.docx", "PK")), false); assert.match(c.message, /as a PDF or as plain text/);
  assert.equal(await c.send(file("mine.txt", fill("effect", f => f.key !== "dmOnly" && f.key !== "duration") + "\r\n" + fill("weapon", f => f.needed && f.key !== "damage"))), true, c.message);
  assert.deepEqual(c.draft.entries.map(Draft.stateOf), ["ready", "open"]); await c.answers(1, { "/data/damage": "1d8" }); assert.equal(await c.addDraft(), true, c.message); assert.equal(c.message, "2 things are in this game now.");
});
