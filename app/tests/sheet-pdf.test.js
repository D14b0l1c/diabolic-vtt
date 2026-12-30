// Run from repository root: node --test app/tests/sheet-pdf.test.js
// A hero from the fillable 5e character sheet PDF or one exported from another tool (docs/sheet-pdf.md): the form's boxes are read however the file was saved,
// land in the same boxes of the app's sheet, and what is not such a sheet is refused in words. The PDFs are made here: the form
// itself belongs to its publisher and is not in the repository. Every hero is invented.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("node:zlib");
const PdfForm = require("../client/pdf-form.js");
const SheetPdf = require("../client/sheet-pdf.js");
const HeroFile = require("../engine/hero-file.js");
const { apiFixture } = require("./api-test-kit.js");

const str = s => /^[\x20-\x7e]*$/.test(s) ? "(" + s.replace(/[\\()]/g, "\\$&") + ")" : "<FEFF" + [...Buffer.from(s, "utf16le").swap16()].map(b => b.toString(16).padStart(2, "0")).join("") + ">";
const field = (name, v) => `<< /T ${str(name)} ` + (typeof v === "boolean" ? `/FT /Btn /AS /${v ? "Yes" : "Off"}${v ? " /V /Yes" : ""} >>` : `/FT /Tx /V ${str(v)} >>`);
// a PDF with these fields; packed: the objects are inside a compressed object stream, as the publisher's form has them
function pdf(fields, { packed = false, trailer = "", more = "" } = {}) {
  const names = Object.keys(fields), objs = [[1, "<< /Type /Catalog /AcroForm 2 0 R >>"], [2, `<< /Fields [${names.map((_, i) => i + 10 + " 0 R").join(" ")}] >>`], ...names.map((n, i) => [i + 10, field(n, fields[n])])];
  const parts = [Buffer.from("%PDF-1.7\r%\xe2\xe3\r\n", "latin1")];
  if (packed) {
    let at = 0; const heads = objs.map(([n, t]) => { const h = `${n} ${at}`; at += t.length + 1; return h; }).join(" ") + " ", data = zlib.deflateSync(Buffer.from(heads + objs.map(o => o[1]).join("\n"), "latin1"));
    parts.push(Buffer.from(`5 0 obj\r<</Type/ObjStm/N ${objs.length}/First ${heads.length}/Filter/FlateDecode/Length ${data.length}>>stream\r\n`), data, Buffer.from("\r\nendstream\rendobj\r6 0 obj <</Type/XRef/Root 1 0 R/Length 0>>stream\r\n\r\nendstream endobj\n"));
  } else parts.push(Buffer.from(objs.map(([n, t]) => `${n} 0 obj\n${t}\nendobj\n`).join("") + `trailer << /Root 1 0 R ${trailer} >>\n`, "latin1"));
  return new Uint8Array(Buffer.concat([...parts, Buffer.from(more + "%%EOF", "latin1")]));
}
// a PDF as the exporting tool writes it: the boxes lie on the pages, and nothing in the file lists them as a form
function exportedPdf(...pages) {
  const objs = [], kids = []; let n = 10;
  for (const fields of pages) { const page = n++, ids = Object.entries(fields).map(([k, v]) => { objs.push([n, field(k, v).replace("<< ", "<< /Subtype /Widget ")]); return n++ + " 0 R"; }); objs.unshift([page, `<< /Type /Page /Annots [${ids.join(" ")}] >>`]); kids.push(page + " 0 R"); }
  return new Uint8Array(Buffer.from("%PDF-1.7\n" + [[1, "<< /Type /Catalog /Pages 2 0 R >>"], [2, `<< /Type /Pages /Kids [${kids.join(" ")}] >>`], ...objs].map(([i, t]) => `${i} 0 obj\n${t}\nendobj\n`).join("") + "trailer << /Root 1 0 R >>\n%%EOF", "latin1"));
}
// an invented hero in the boxes of the exported sheet (the layout of late 2024)
const EXPORTED = [{ CharacterName: "Tamsin Reed", "CLASS  LEVEL": "Bard 5", "PLAYER NAME": "someplayer", RACE: "Halfling", BACKGROUND: "Entertainer", "EXPERIENCE POINTS": "(Milestone)",
  STR: "8", STRmod: "-1", DEX: "14", "DEXmod ": "+2", CON: "12", CONmod: "+1", INT: "10", INTmod: "+0", WIS: "13", WISmod: "+1", CHA: "17", CHamod: "+3",
  StrProf: "", "ST Strength": "-1", DexProf: "\u2022", "ST Dexterity": "+5", ConProf: "", "ST Constitution": "+1", ChaProf: "\u2022", "ST Charisma": "+6", Defenses: "Resistances - Fire",
  AcrobaticsProf: "P", Acrobatics: "+5", AcrobaticsMod: "DEX", AnimalHandlingProf: "", Animal: "+1", ArcanaProf: "H", Arcana: "+1", PerformanceProf: "E", Performance: "+9", SleightOfHandProf: "P", SleightofHand: "+5",
  AdditionalSenses: "Darkvision 60 ft.", CustomSkill1: "Cooking", "Custom Skill Bonus 1": "+4", AC: "14", ProfBonus: "+3", Speed: "25 ft. (Walking)", MaxHP: "33", CurrentHP: "7", Total: "5d8", HD: "", ProficienciesLang: "=== ARMOR === \nLight Armor", Actions1: "=== ACTIONS === \nStandard Actions",
  "Wpn Name": "Rapier", "Wpn1 AtkBonus": "+5", "Wpn1 Damage": "1d8+2 Piercing", "Wpn Notes 1": "Martial, Finesse", "Wpn Name 2": "Vicious Mockery", "Wpn2 AtkBonus ": "WIS 14", "Wpn2 Damage ": "2d4 Psychic", "Wpn Name 6": "Dagger", "Wpn6 AtkBonus": "+5", "Wpn6 Damage": "1d4+2 Piercing" },
{ CharacterName2: "Tamsin Reed", FeaturesTraits1: "=== BARD FEATURES ===", FeaturesTraits2: "* Song of Rest", FeaturesTraits3: "", GP: "1,204", "Eq Name0": "Rapier", "Eq Qty0": "1", "Eq Weight0": "2 lb.", "Eq Name1": "Torch", "Eq Qty1": "10", "Attuned Name1": "Lute of Echoes", "Attuned Qty1": "1" },
{ FeaturesTraits4: "* Lucky", "Eq Name26": "Bell", "Eq Qty26": "2" },
{ AGE: "31", ALIGNMENT: "Chaotic Good", HAIR: "Red", GENDER: "", FAITH: "The Road", AlliesOrganizations: "The Players", "PersonalityTraits ": "Hums", Backstory: "Ran away twice.", AdditionalNotes1: "Owes a favor" },
{ spellCastingAbility0: "CHA", spellSaveDC0: "14", spellAtkBonus0: "+6", spellCastingClass0: "Bard", spellNameHeader0: "SPELL NAME", spellHeader0: "=== CANTRIPS ===", spellSlotHeader0: "(At Will)", spellPrepared0: "O", spellName0: "Vicious Mockery", spellSource0: "Bard",
  spellNameBlankHeader1: "", spellHeader1: "=== 1st LEVEL ===", spellSlotHeader1: "4 Slots OOOO", spellName1: "Healing Word", spellName2: "Sleep" },
{ spellHeader2: "=== 2nd LEVEL ===", spellSlotHeader2: "3 Slots OOO", spellName3: "Shatter", SpellName34: "" }];
const SHEET = { CharacterName: "Zoë \"Quill\" (the Quick)", ClassLevel: "Rogue (Thief) 3 / Wizard 2", "Race ": "Half-Elf", PlayerName: "A Player", XP: "6,500 XP", Alignment: "CG", Background: "Spy",
  STR: "8", STRmod: "-1", DEX: "+4", "DEXmod ": "18", CON: "14", CONmod: "+2", INT: "16", INTmod: "", WIS: "", WISmod: "+1", CHA: "", CHamod: "",
  AC: "16", HPMax: "33", HPCurrent: "20", Speed: "30 ft.", HDTotal: "3d8+2d6", "ST Dexterity": "+7", "ST Strength": "+2", "Check Box 11": false, "Check Box 18": true, "Check Box 20": true, "Check Box 23": true, "Check Box 24": false, "Check Box 12": true,
  Acrobatics: "+7", "Stealth ": "+10", "Perception ": "+4", "Athletics": "+3",
  "Wpn Name": "Shortbow", "Wpn1 AtkBonus": "+7", "Wpn1 Damage": "1d6+4 piercing", "Wpn Name 2": "Poison Spray", "Wpn2 AtkBonus ": "DC 14 Con", "Wpn2 Damage ": "2d12", "Wpn Name 3": "", AttacksSpellcasting: "Sneak attack 2d6",
  GP: "42", CP: "", Equipment: "Rope", "Features and Traits": "Fast Hands", "Feat+Traits": "Darkvision", "PersonalityTraits ": "Curious", FactionName: "Night Owls", Allies: "The Guild", Backstory: "Born at sea.\\",
  "Spellcasting Class 2": "Wizard", "SpellcastingAbility 2": "INT", "SpellSaveDC  2": "14", "Spells 1014": "Light", "Spells 1022": "Mage Hand", "Spells 1015": "Shield", "Spells 1033": "Sleep", "SlotsTotal 19": "4", "Spells 1046": "Invisibility", "Spells 101013": "Wish" };

test("the boxes are read from a plain file and from one with packed objects, whatever signs are in them", async () => {
  for (const packed of [false, true]) {
    const { fields } = await PdfForm.read(pdf(SHEET, { packed }));
    assert.deepEqual(fields, { ...SHEET }, "packed: " + packed);
  }
});

test("a file filled in later and saved on top holds the later words; groups, octal signs and choices are read", async () => {
  const more = "10 0 obj << /T (CharacterName) /FT /Tx /V (New \\\r\nname \\101\\) \\(\\)) >> endobj\n2 0 obj << /Fields [10 0 R 90 0 R] >> endobj\n" +
    "90 0 obj << /T (group) /FT /Tx /Kids [91 0 R 92 0 R 90 0 R] >> endobj 91 0 obj << /T (one) /V 93 0 R >> endobj 92 0 obj << /T (two) /FT /Ch /V [(a) (b)] >> endobj 93 0 obj (far) endobj\ntrailer << /Root 1 0 R >>\n";
  assert.deepEqual((await PdfForm.read(pdf({ CharacterName: "Old" }, { packed: true, more }))).fields, { CharacterName: "New name A) ()", "group.one": "far", "group.two": "a, b" });
});

test("what is no such sheet is refused with the reason, and a hostile file ends", async () => {
  const code = async (bytes, read = SheetPdf.read) => { try { await read(bytes); return "read"; } catch (e) { assert.ok(e instanceof PdfForm.PdfError, String(e.stack)); assert.ok(e.message.length > 15); return e.code; } };
  assert.equal(await code(Buffer.from("hello")), "BAD_PDF");
  assert.equal(await code(pdf({})), "NO_FORM");
  assert.equal(await code(pdf(SHEET, { trailer: "/Encrypt 9 0 R" })), "LOCKED_PDF");
  assert.equal(await code(pdf({ "First name": "X" })), "OTHER_FORM");
  assert.equal(await code(pdf(Object.fromEntries(Object.keys(SHEET).map(k => [k, ""])))), "EMPTY_FORM");
  assert.equal(await code(Buffer.from("%PDF-1.7\n1 0 obj " + "[".repeat(5000))), "BAD_PDF", "nested without end");
  const bomb = zlib.deflateSync(Buffer.alloc(25e6, 32));
  assert.equal(await code(Buffer.concat([Buffer.from("%PDF-1.7\n5 0 obj<</Type/ObjStm/N 1/First 4/Filter/FlateDecode>>stream\n"), bomb, Buffer.from("\nendstream")])), "BAD_PDF", "unpacks to too much");
  const cut = pdf(SHEET, { packed: true }); assert.notEqual(await code(cut.subarray(0, 400)), "read");
});

test("each box lands in the same box of the app's sheet", async () => {
  const { sheet: s, notes, gaps } = await SheetPdf.read(pdf(SHEET, { packed: true }));
  assert.deepEqual([s.name, s.cls, s.level, s.race, s.xp, s.ac, s.hpMax, s.speed, s.hitDice], ["Zoë \"Quill\" (the Quick)", "Rogue 3 / Wizard 2", 5, "Half-Elf", 6500, 16, 33, 30, "3d8+2d6"]);
  assert.deepEqual(s.classes, [{ classId: "rogue", level: 3 }, { classId: "wizard", level: 2 }]);
  assert.deepEqual(s.abil, { str: 8, dex: 18, con: 14, int: 16, wis: 12, cha: 10 }, "score and modifier in either box, or only one of them");
  assert.deepEqual(s.saves, { str: true, dex: true, con: false, int: true, wis: false, cha: false }, "the circle, or the bonus of a trained hero");
  assert.deepEqual(s.skills, { Acrobatics: 1, Perception: 1, Stealth: 2 });
  assert.deepEqual(s.attacks, [{ name: "Shortbow", hit: 7, dmg: "1d6+4 piercing" }, { name: "Poison Spray", hit: 0, dmg: "2d12", save: { dc: 14, abil: "con" } }]);
  assert.equal(s.spells, "Wizard, save DC 14\nCantrips: Light, Mage Hand\nLevel 1 (4 slots): Shield, Sleep\nLevel 2: Invisibility\nLevel 9: Wish");
  assert.deepEqual([s.spellAbil, s.inventory, s.allies, s.backstory, s.traits, s.features, s.features2], ["int", "Rope\nCoins on the sheet: 42 gp", "Night Owls\nThe Guild", "Born at sea.\\", "Curious", "Fast Hands", "Darkvision"]);
  assert.match(s.notes, /Rogue \(Thief\) 3/); assert.match(s.notes, /Sneak attack 2d6/); assert.match(s.notes, /Athletics \+3/);
  assert.deepEqual(gaps.map(g => [g.path, g.box, g.value]), [["/abil/wis", "number", "12"], ["/abil/cha", "number", ""]]); assert.ok(notes.some(n => /Athletics \+3/.test(n)), JSON.stringify(notes));
  assert.ok(!JSON.stringify(s).includes("A Player"), "whose hero it is stays behind");
});

test("an exported sheet: boxes without a form, its marks, lists over several pages and spells by level", async () => {
  const { sheet: s, notes } = await SheetPdf.read(exportedPdf(...EXPORTED));
  assert.deepEqual([s.name, s.cls, s.level, s.race, s.background, s.xp, s.ac, s.hpMax, s.speed, s.hitDice, s.alignment, s.age, s.hair], ["Tamsin Reed", "Bard 5", 5, "Halfling", "Entertainer", undefined, 14, 33, 25, "5d8", "Chaotic Good", "31", "Red"]);
  assert.deepEqual(s.abil, { str: 8, dex: 14, con: 12, int: 10, wis: 13, cha: 17 });
  assert.deepEqual(s.saves, { str: false, dex: true, con: false, int: false, wis: false, cha: true });
  assert.deepEqual(s.skills, { Acrobatics: 1, Performance: 2, "Sleight of Hand": 1 }, "half a bonus has no dot, and is said");
  assert.ok(notes.some(n => /Arcana \+1/.test(n)) && !notes.some(n => /check it/.test(n)), JSON.stringify(notes));
  assert.deepEqual(s.attacks, [{ name: "Rapier", hit: 5, dmg: "1d8+2 Piercing" }, { name: "Vicious Mockery", hit: 0, dmg: "2d4 Psychic", save: { dc: 14, abil: "wis" } }, { name: "Dagger", hit: 5, dmg: "1d4+2 Piercing" }]);
  assert.equal(s.spells, "Bard, save DC 14, attack +6\nCantrips: Vicious Mockery\nLevel 1 (4 slots): Healing Word, Sleep\nLevel 2 (3 slots): Shatter");
  assert.equal(s.inventory, "Lute of Echoes (attuned)\nRapier\nTorch x10\nBell x2\nCoins on the sheet: 1,204 gp");
  assert.equal(s.features, "=== BARD FEATURES ===\n* Song of Rest\n* Lucky");
  assert.deepEqual([s.spellAbil, s.traits, s.allies, s.backstory], ["cha", "Hums", "The Players", "Ran away twice."]);
  for (const said of ["Resistances - Fire", "Darkvision 60 ft.", "Faith: The Road", "Cooking +4", "Martial, Finesse", "Standard Actions", "Owes a favor"]) assert.ok(s.notes.includes(said), said);
  assert.ok(!JSON.stringify(s).includes("someplayer"));
});

test("long features go on in the second box, and what still does not fit is said", async () => {
  const line = "* " + "word ".repeat(39) + "\n", long = n => ({ ...EXPORTED[1], FeaturesTraits1: line.repeat(n) });
  const two = await SheetPdf.read(exportedPdf(EXPORTED[0], long(40)));
  assert.ok(two.sheet.features.length <= 6000 && two.sheet.features2.length > 1000 && /^\* word/.test(two.sheet.features2)); assert.ok(!two.notes.some(n => /left out/.test(n)));
  assert.ok((await SheetPdf.read(exportedPdf(EXPORTED[0], long(90)))).notes.some(n => /left out: more features/.test(n)));
});

test("a class the app does not know, and numbers that are none, are asked about and have a stand-in", () => {
  const { sheet: s, gaps } = SheetPdf.hero({ CharacterName: "", ClassLevel: "Artificer 4", AC: "see notes", HPMax: "", STR: "45" });
  assert.deepEqual([s.name, s.cls, s.level, s.classes, s.ac, s.hpMax, s.speed, s.abil.str], ["New hero", "Artificer 4", 4, undefined, 10, 10, 30, 10]);
  const at = Object.fromEntries(gaps.map(g => [g.path, g]));
  for (const path of ["/name", "/cls", "/ac", "/hpMax", "/speed", "/abil/str"]) assert.ok(at[path] && !at[path].optional, path);
  assert.match(at["/cls"].help, /Artificer 4/); assert.match(at["/ac"].help, /see notes/); assert.equal(at["/ac"].skip, "10 is used");
  assert.ok(at["/race"].optional && at["/inventory"].box === "long");
  for (const g of gaps) assert.ok(g.label && g.skip && !/[/_{}]|undefined|null/.test(g.label), JSON.stringify(g));
});

// ---------- spots to fill in or skip, and the game's lists ----------
const SRD = Object.fromEntries(["weapons", "armor", "gear", "tools", "packs", "magic-items", "spells", "feats", "conditions"].map(f => [f, require(`../catalogs/srd-5.1/${f}.json`)]));
const engine = { classes: require("../engine/classes-2014.js"), heroSpells: require("../engine/hero-spells.js"), buildSheet: require("../engine/build-sheet.js") };
const LISTS = { catalogs: engine.buildSheet.catalogsFor(SRD, []), engine };
const GAPPY = { CharacterName: "Odo Fenn", ClassLevel: "Cleric 3", "Race ": "Dwarf", STR: "14", DEX: "12", CON: "14", INT: "10", WIS: "16", CHA: "8", AC: "", HPMax: "", Speed: "25",
  "Wpn Name": "Mace", "Wpn Name 2": "Family heirloom", Equipment: "Chain mail, shield, Daggr, 2 handaxes; 20 arrows\nCrossbow, light", "Spells 1015": "Cure Wonds", "Spells 1023": "Bless", "Spells 1024": "Moon Whisper", "SlotsTotal 19": "4", "SlotsTotal 20": "2" };

test("what is missing is asked, with what can be worked out already in the box", () => {
  const { sheet: s, gaps } = SheetPdf.hero(GAPPY, LISTS), at = Object.fromEntries(gaps.map(g => [g.path, g]));
  assert.deepEqual([at["/ac"].value, at["/hpMax"].value], ["18", "24"], "chain mail and shield; 8 + 2 on the first level, then the average of 5 + 2 twice");
  assert.deepEqual([at["/attacks/0/hit"].value, at["/attacks/0/dmg"].value], ["4", "1d6+2 bludgeoning"]);
  assert.ok(at["/attacks/1/hit"].optional, "what no list knows may well have no numbers");
  assert.deepEqual([at["/things/2"].box, at["/things/2"].options], ["choice", ["Dagger"]]); assert.deepEqual([at["/spells/0"].box, at["/spells/0"].options], ["choice", ["Cure Wounds"]]);
  assert.ok(!Object.keys(at).some(p => /^\/things\/(0|1|3|4|5)$|^\/spells\/[12]/.test(p)), "nothing is asked about what is known or like nothing");
  assert.deepEqual(s.attacks.map(a => [a.name, a.hit, a.dmg]), [["Mace", 4, "1d6+2 bludgeoning"], ["Family heirloom", 0, ""], ["handaxes", 4, "1d6+2 slashing"], ["Crossbow, light", 3, "1d8+1 piercing"]]);
});

test("answers are taken, a bad one is asked again with the reason, and a skipped one is said on the hero", () => {
  const raw = { fields: GAPPY, answers: {} };
  const one = SheetPdf.fill(raw, { "/ac": "17", "/hpMax": "lots", "/spells/0": "Cure Wounds", "/things/2": "Dagger", "/attacks/0/hit": "" }, LISTS);
  assert.deepEqual(raw.answers, {}, "what was read stays as it was");
  const now = SheetPdf.hero(one.raw.fields, { ...LISTS, answers: one.raw.answers }), hp = now.gaps.find(g => g.path === "/hpMax");
  assert.equal(now.sheet.ac, 17); assert.equal(hp.value, "lots"); assert.match(hp.why, /whole number from 1 to 999/); assert.ok(!now.gaps.some(g => g.path === "/ac"));
  assert.ok(now.sheet.attacks.some(a => a.name === "Dagger")); assert.deepEqual(now.sheet.casting.spells[0], { id: "cure-wounds", classId: "cleric", prepared: true });
  assert.deepEqual(one.skipped, ["Mace: bonus to hit: +4 is used."]); assert.match(now.sheet.notes, /stand-in is used:\nMace: bonus to hit: \+4 is used\./);
  assert.deepEqual(SheetPdf.gaps(SheetPdf.fill(raw, { "/things/2": "Greatsword" }, LISTS).raw, LISTS).filter(g => g.why).map(g => g.path), ["/things/2"], "only what was offered");
});

test("the buttons below the spots: skip them all, change what was said", () => {
  const first = SheetPdf.heroFileOf({ fields: GAPPY, answers: {} }, HeroFile, LISTS), id = t => JSON.parse(t).hero.id;
  const none = SheetPdf.answer(first, "skip", null, HeroFile, LISTS);
  assert.deepEqual(none.gaps, []); assert.ok(none.skipped.length >= 5 && !none.skipped.some(s => /stays empty/.test(s)), JSON.stringify(none.skipped)); assert.equal(id(none.text), id(first.text), "the same hero");
  const some = SheetPdf.answer(first, "save", { "/ac": "17" }, HeroFile, LISTS), again = SheetPdf.answer(some, "change", null, HeroFile, LISTS);
  assert.deepEqual([again.before, again.asking, again.gaps.some(g => g.path === "/ac")], [{ "/ac": "17" }, true, true]);
  const weak = SheetPdf.heroFileOf({ fields: { ...GAPPY, CON: "" }, answers: {} }, HeroFile, LISTS), all = Object.fromEntries(weak.gaps.map(g => [g.path, g.value]));
  assert.equal(all["/hpMax"], "18"); assert.equal(SheetPdf.answer(weak, "save", { ...all, "/abil/con": "14" }, HeroFile, LISTS).numbers.hpMax, 24, "hit points nobody touched follow the Constitution");
  assert.equal(SheetPdf.answer(weak, "save", { ...all, "/abil/con": "14", "/hpMax": "20" }, HeroFile, LISTS).numbers.hpMax, 20);
  const typo = SheetPdf.answer(weak, "save", { ...all, "/abil/con": "x" }, HeroFile, LISTS), better = SheetPdf.answer(typo, "save", { "/abil/con": "14" }, HeroFile, LISTS);
  assert.deepEqual([typo.gaps.map(g => g.path), better.gaps, better.numbers.hpMax], [["/abil/con"], [], 24], "also when the Constitution comes later");
  const back = SheetPdf.answer(better, "change", null, HeroFile, LISTS); assert.equal(SheetPdf.answer(back, "save", { ...back.before, "/abil/con": "16" }, HeroFile, LISTS).numbers.hpMax, 27);
  const bare = SheetPdf.answer(SheetPdf.heroFileOf({ fields: { CharacterName: "", ClassLevel: "x" }, answers: {} }, HeroFile, LISTS), "skip", null, HeroFile, LISTS); assert.deepEqual([bare.gaps, JSON.parse(bare.text).hero.name], [[], "New hero"]);
});

test("spells become ones the hero can cast: prepared as the sheet marks them, an item's stay text, slots that differ are said", () => {
  const rows = [["Guidance", "O", "Cleric"], ["Bless", "P", "Cleric"], ["Bane", "O", "Cleric"], ["Shield of Faith", "O", "Cleric (Always Prepared)"], ["Fireball", "O", "Staff of Fire"], ["Moon Whisper", "P", "Cleric"]], f = { "CLASS  LEVEL": "Cleric 3", CharacterName: "Odo Fenn", STRmod: "+2", StrProf: "", FeaturesTraits1: "", spellHeader0: "=== CANTRIPS ===" };
  rows.forEach(([name, mark, source], i) => { if (i === 1) Object.assign(f, { spellHeader1: "=== 1st LEVEL ===", spellSlotHeader1: "2 Slots OO" }); Object.assign(f, { ["spellPrepared" + i]: mark, ["spellName" + i]: name, ["spellSource" + i]: source, ["spellCastingTime" + i]: "1BA", ["spellSaveHit" + i]: "WIS 13", ["spellRange" + i]: "60 ft." }); });
  const { sheet: s, notes } = SheetPdf.hero({ ...f, "Wpn Name": "", STR: "14", "Eq Name0": "Rope", MaxHP: "24" }, LISTS);
  assert.deepEqual(s.casting.spells, [{ id: "guidance", classId: "cleric" }, { id: "bless", classId: "cleric", prepared: true }, { id: "shield-of-faith", classId: "cleric", prepared: true },
    { id: "moon-whisper", classId: "cleric", name: "Moon Whisper", level: 1, castingTime: "1 bonus action", range: "60 ft.", save: "wis", prepared: true }]);
  assert.match(s.spells, /Fireball/); assert.ok(notes.some(n => /level 1: 2 on the sheet, 4 here/.test(n)) && notes.some(n => /Moon Whisper/.test(n)), JSON.stringify(notes));
});

test("the PDF goes into a server's saved heroes and a game; twice is one hero; a hero file still goes through", { timeout: 120000 }, async t => {
  const f = await apiFixture(t), one = await f.screen("player", "Player One"), h = { "x-connection": one.id };
  const { text, notes } = await SheetPdf.asHeroFile(new Blob([pdf(SHEET, { packed: true })]), HeroFile, LISTS), id = JSON.parse(text).hero.id;
  assert.ok(notes.length);
  const take = async () => { const r = await f.post("/api/saved-heroes/import?step=apply", text, h); return [r.status, (await r.json()).state]; };
  assert.deepEqual(await take(), [200, "new"]); assert.deepEqual(await take(), [200, "same"]);
  assert.equal((await f.post("/api/action", { type: "heroLoad", id }, h)).status, 200);
  const s = (await f.screen("dm", "Test DM")).hello.state.sheets.find(x => x.id === id);
  assert.deepEqual([s.name, s.cls, s.level, s.ac, s.hp, s.hpMax, s.abil.dex, s.skills.Stealth, s.attacks[0].hit, s.attacks[1].save.dc, s.traits, s.xp], ["Zoë \"Quill\" (the Quick)", "Rogue 3 / Wizard 2", 5, 16, 33, 33, 18, 2, 7, 14, "Curious", 6500]);
  assert.deepEqual([s.casting.spells.length, s.casting.spells.find(x => x.id === "shield").prepared], [6, true], "the spells are there to cast");
  assert.deepEqual(await SheetPdf.asHeroFile(new Blob([text]), HeroFile), { text, notes: [] });
  // the exported sheet goes the same way
  const other = await SheetPdf.asHeroFile(new Blob([exportedPdf(...EXPORTED)]), HeroFile, LISTS), r = await f.post("/api/saved-heroes/import?step=check", other.text, h), said = await r.json();
  assert.deepEqual([r.status, said.name, said.cls, said.level, said.missing], [200, "Tamsin Reed", "Bard 5", 5, []]);
  // and one with made-up spells is not told that they are missing
  const own = await f.post("/api/saved-heroes/import?step=check", SheetPdf.heroFileOf({ fields: GAPPY, answers: {} }, HeroFile, LISTS).text, h); assert.deepEqual((await own.json()).missing, []);
});

test("the example files in docs/hero-files.md: a hand-filled hero comes in as it is written, and a name is enough", { timeout: 120000 }, async t => {
  const doc = require("node:fs").readFileSync(require("node:path").join(__dirname, "../../docs/hero-files.md"), "utf8");
  const example = JSON.parse([...doc.matchAll(/```json\n([\s\S]*?)```/g)].map(m => m[1]).find(j => j.includes("Odo Fenn")));
  const f = await apiFixture(t), one = await f.screen("player", "Player One"), h = { "x-connection": one.id };
  const bring = async file => {
    const said = await (await f.post("/api/saved-heroes/import?step=check", JSON.stringify(file), h)).json(); assert.deepEqual(said.missing, []);
    const r = await f.post("/api/saved-heroes/import?step=apply", JSON.stringify(file), h), { id } = await r.json(); assert.equal(r.status, 200);
    assert.equal((await f.post("/api/action", { type: "heroLoad", id }, h)).status, 200);
    return (await f.screen("dm", "Test DM")).hello.state.sheets.find(s => s.name === file.hero.name);
  };
  const s = await bring(example), want = example.hero;
  for (const k of ["cls", "race", "background", "alignment", "abil", "ac", "hpMax", "speed", "hitDice", "xp", "attacks", "inventory"]) assert.deepEqual(s[k], want[k], k);
  assert.deepEqual([s.level, s.skills.Medicine, s.saves.wis, s.saves.str, s.casting.spells.length], [3, 1, true, false, 2]);
  const bare = await bring({ ...example, hero: { name: "Only Name" } }); assert.deepEqual([bare.level, bare.ac, bare.hpMax, bare.speed, bare.abil.str], [1, 10, 10, 30, 10]);
});
