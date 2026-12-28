// Run from repository root: node --test app/tests/sheet-pdf.test.js
// A hero from the fillable 5e character sheet PDF (docs/sheet-pdf.md): the form's boxes are read however the file was saved,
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
  const { sheet: s, notes } = await SheetPdf.read(pdf(SHEET, { packed: true }));
  assert.deepEqual([s.name, s.cls, s.level, s.race, s.xp, s.ac, s.hpMax, s.speed, s.hitDice], ["Zoë \"Quill\" (the Quick)", "Rogue 3 / Wizard 2", 5, "Half-Elf", 6500, 16, 33, 30, "3d8+2d6"]);
  assert.deepEqual(s.classes, [{ classId: "rogue", level: 3 }, { classId: "wizard", level: 2 }]);
  assert.deepEqual(s.abil, { str: 8, dex: 18, con: 14, int: 16, wis: 12, cha: 10 }, "score and modifier in either box, or only one of them");
  assert.deepEqual(s.saves, { str: true, dex: true, con: false, int: true, wis: false, cha: false }, "the circle, or the bonus of a trained hero");
  assert.deepEqual(s.skills, { Acrobatics: 1, Perception: 1, Stealth: 2 });
  assert.deepEqual(s.attacks, [{ name: "Shortbow", hit: 7, dmg: "1d6+4 piercing" }, { name: "Poison Spray", hit: 0, dmg: "2d12", save: { dc: 14, abil: "con" } }]);
  assert.equal(s.spells, "Wizard, save DC 14\nCantrips: Light, Mage Hand\nLevel 1 (4 slots): Shield, Sleep\nLevel 2: Invisibility\nLevel 9: Wish");
  assert.deepEqual([s.spellAbil, s.inventory, s.allies, s.backstory, s.traits, s.features, s.features2], ["int", "Rope\nCoins on the sheet: 42 gp", "Night Owls\nThe Guild", "Born at sea.\\", "Curious", "Fast Hands", "Darkvision"]);
  assert.match(s.notes, /Rogue \(Thief\) 3/); assert.match(s.notes, /Sneak attack 2d6/); assert.match(s.notes, /Athletics \+3/);
  assert.ok(notes.some(n => /Wisdom/.test(n) && /check/.test(n)) && notes.some(n => /Charisma/.test(n)) && notes.some(n => /Athletics \+3/.test(n)), JSON.stringify(notes));
  assert.ok(!JSON.stringify(s).includes("A Player"), "whose hero it is stays behind");
});

test("a class the app does not know, and numbers that are none, stay words", () => {
  const { sheet: s, notes } = SheetPdf.hero({ CharacterName: "", ClassLevel: "Artificer 4", AC: "see notes", HPMax: "", STR: "45" });
  assert.deepEqual([s.name, s.cls, s.level, s.classes, s.ac, s.hpMax, s.abil.str], ["New hero", "Artificer 4", 4, undefined, undefined, undefined, 10]);
  assert.ok(/class and level/.test(notes[0]) && /Armor Class/.test(notes[0]) && /hit points/.test(notes[0]), notes[0]);
});

test("the PDF goes into a server's saved heroes and a game; twice is one hero; a hero file still goes through", { timeout: 120000 }, async t => {
  const f = await apiFixture(t), one = await f.screen("player", "Player One"), h = { "x-connection": one.id };
  const { text, notes } = await SheetPdf.asHeroFile(new Blob([pdf(SHEET, { packed: true })]), HeroFile), id = JSON.parse(text).hero.id;
  assert.ok(notes.length);
  const take = async () => { const r = await f.post("/api/saved-heroes/import?step=apply", text, h); return [r.status, (await r.json()).state]; };
  assert.deepEqual(await take(), [200, "new"]); assert.deepEqual(await take(), [200, "same"]);
  assert.equal((await f.post("/api/action", { type: "heroLoad", id }, h)).status, 200);
  const s = (await f.screen("dm", "Test DM")).hello.state.sheets.find(x => x.id === id);
  assert.deepEqual([s.name, s.cls, s.level, s.ac, s.hp, s.hpMax, s.abil.dex, s.skills.Stealth, s.attacks[0].hit, s.attacks[1].save.dc, s.traits, s.xp], ["Zoë \"Quill\" (the Quick)", "Rogue 3 / Wizard 2", 5, 16, 33, 33, 18, 2, 7, 14, "Curious", 6500]);
  assert.deepEqual(await SheetPdf.asHeroFile(new Blob([text]), HeroFile), { text, notes: [] });
});
