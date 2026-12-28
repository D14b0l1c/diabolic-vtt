// Run from repository root: node --test app/tests/own-people-conditions.test.js
// NPCs and conditions of a homebrew collection before they are at the table: what a file, a table and pasted text may say of them, what is
// refused and how, what an own condition does to rolls and speed, and how the page writes them. The table itself: storage/play-people.test.js.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { look } = require("../engine/import-check.js");
const Table = require("../engine/homebrew-csv.js");
const Reader = require("../engine/homebrew-text.js");
const Fields = require("../engine/homebrew-fields.js");
const Kinds = require("../engine/homebrew-kinds.js");
const Npc = require("../engine/npc.js");
const C = require("../engine/conditions-2014.js");
const concentration = require("../engine/concentration-2014.js");
const OwnContent = require("../client/own-content.js");

const COMMONER = "srd-5-1:monster:commoner", known = [COMMONER], packOf = (...entries) => ({ format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id: "quay", author: "Quay Lab" }, packVersion: "1.0.0", ruleset: "5e-2014", entries });
const found = (kind, name, data, more = {}) => look(Buffer.from(JSON.stringify(packOf({ kind, id: "it", name, data, ...more }))), { known }).findings.filter(f => f.path !== "/license" && f.code !== "UNKNOWN_LICENSE");
const errors = (...a) => found(...a).filter(f => f.severity === "error").map(f => [f.code, f.path]);

test("somebody: a race is needed, their numbers are their own or a monster's, and what is wrong is named at its field", () => {
  assert.deepEqual(errors("npc", "Ada Reed", { race: "Human", statBlock: { ac: 13, hp: 9 } }), []); assert.deepEqual(errors("npc", "Ada Reed", { race: "Human", monster: COMMONER, dmNotes: "x" }), []);
  assert.deepEqual(found("npc", "Ada Reed", { race: "Human" }).map(f => [f.severity, f.code]), [["warning", "DEFAULT_USED"]]);
  for (const [data, path] of [[{}, "/data/race"], [{ race: "Human", monster: COMMONER, statBlock: { ac: 12 } }, "/data/monster"], [{ race: "Human", monster: "srd-5-1:monster:no-such" }, "/data/monster"], [{ race: "Human", statBlock: { ac: "very" } }, "/data/statBlock/ac"], [{ race: "Human", statBlock: { hp: 5000 } }, "/data/statBlock/hp"],
    [{ race: "Human", picture: "https://example.org/a.png" }, "/data/picture"], [{ race: "Human", sheet: { hp: 3 } }, "/data/sheet"], [{ race: "Human", dmNotes: "x".repeat(6001) }, "/data/dmNotes"], [{ race: "R".repeat(41) }, "/data/race"]]) assert.ok(errors("npc", "Ada Reed", data).some(([, p]) => p === path), path + " " + JSON.stringify(errors("npc", "Ada Reed", data)));
  assert.ok(errors("npc", "N".repeat(41), { race: "Human" }).some(([c, p]) => c === "TOO_LARGE" && p === "/name"));
});

test("what somebody is at the table: a sheet with their numbers, and the DM's notes beside it, never on it", () => {
  const p = Npc.personOf({ name: "Ada Reed", data: { race: "Elf", class: "rogue", level: 2, role: "Smuggler", text: "Quick.", dmNotes: "She has the key.", statBlock: { ac: 14, hp: 11, abilities: { dex: 16 }, saves: "Dex +5", skills: "Stealth +7", actions: [{ name: "Dagger", text: "Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 5 (1d4 + 3) piercing damage." }] } } }, "hb-quay:npc:ada");
  assert.deepEqual([p.sheet.name, p.sheet.race, p.sheet.cls, p.sheet.level, p.sheet.role, p.sheet.ac, p.sheet.hpMax, p.sheet.abil.dex, p.sheet.abil.str, p.sheet.saves.dex, p.sheet.attacks[0].hit], ["Ada Reed", "Elf", "Rogue 2, Smuggler", 2, "npc", 14, 11, 16, 10, true, 5]);
  assert.equal(p.dmNotes, "She has the key."); assert.ok(!JSON.stringify(p.sheet).includes("key"));
  const none = Npc.personOf({ name: "Ada Reed", data: { race: "Elf", monster: "hb-other:monster:gone" } }, "hb-quay:npc:ada"); assert.equal(none.sheet, null); assert.match(none.why, /does not have/);
});

test("a condition: from the fixed list or a label, and never one the game has", () => {
  assert.deepEqual(found("condition", "Tarred", { text: "Sticky.", does: ["speed-half"] }), []);
  assert.deepEqual(found("condition", "Noticed", { text: "They saw you." }).map(f => [f.severity, f.code]), [["warning", "MANUAL"]]);
  for (const does of [["1d20+5"], ["speed-zero", "x => 1"], "speed-zero", [{ kind: "bonus" }], ["constructor"]]) assert.deepEqual(errors("condition", "Tarred", { does }).map(e => e[1]), ["/data/does"], JSON.stringify(does));
  for (const name of ["Prone", "exhaustion", "Concentrating", "Bloodied"]) assert.ok(errors("condition", name, { does: ["speed-half"] }).some(([c]) => c === "RESERVED_ID"), name);
  assert.ok(errors("condition", "Another name", { does: ["speed-half"] }, { id: "stunned" }).some(([c, p]) => c === "RESERVED_ID" && p === "/id"));
  assert.ok(errors("condition", "C".repeat(41), { does: ["speed-half"] }).length);
  // read again out of a saved game, which may say anything
  assert.deepEqual(Kinds.conditionOf({ name: "  A \n b ", data: { text: 4, does: ["speed-half", "no-such", 7, "speed-half"] } }), { name: "A b", text: "", does: ["speed-half"] });
});

test("both in a table and as pasted text", () => {
  const table = text => { const first = look(Buffer.from(text)), { samples, ...proposal } = first.table.proposal, mapping = { ...proposal, source: { id: "quay", author: "Quay Lab" }, packVersion: "1.0.0", license: { id: "CC0-1.0", redistribution: "allowed" } }; return { kind: proposal.kind, ...look(Buffer.from(text), { known, mapping: { ...Table.checkMapping(mapping, first.table.headers), select: "all" } }) }; };
  const people = table('Name,Race,Class,Level,AC,HP,Abilities,Notes for the DM\nAda Reed,Elf,Rogue,2,14,11,"Str 8, Dex 16, Con 10, Int 10, Wis 10, Cha 12",She has the key.\n'); assert.equal(people.kind, "npc"); assert.equal(people.preview.usable, true, JSON.stringify(people.findings));
  const ada = people.preview.entries[0].data; assert.deepEqual([ada.race, ada.class, ada.level, ada.statBlock.ac, ada.statBlock.hp, ada.statBlock.abilities.dex, ada.dmNotes], ["Elf", "rogue", 2, 14, 11, 16, "She has the key."]);
  assert.deepEqual(table("Name,Race,AC\nAda Reed,Elf,high\n").findings.filter(f => f.severity === "error").map(f => [f.row, f.column]), [[2, "AC"]]);
  const conds = table('Name,What it does,Description\nTarred,Speed halved; Disadvantage on Dexterity saving throws,Sticky.\n'); assert.equal(conds.kind, "condition"); assert.deepEqual(conds.preview.entries[0].data, { does: ["speed-half", "save-dex-disadvantage"], text: "Sticky." });
  const [n, c] = Reader.find(Reader.linesOf("Kind: NPC\nName: Ada Reed\nRace: Elf\nWhat players may know: Quick.\nNotes for the DM only: She has the key.\nIt opens the crypt.\nHit points: 11\n\nKind: Condition\nName: Tarred\nWhat it does: Speed halved\nCannot act")).entries;
  assert.deepEqual([n.kind, n.data.text, n.data.statBlock.hp], ["npc", "Quick.", 11]); assert.match(n.data.dmNotes, /key\.\s+It opens the crypt/); assert.deepEqual([c.kind, c.data.does], ["condition", ["speed-half", "no-actions"]]);
  for (const [code, words] of Object.entries(Fields.DOES)) assert.deepEqual(Fields.read("condition", "does", words), [code], words);
});

test("what an own condition does is what the game's own do: rolls, speed, actions, critical hits and saves", t => {
  const does = { a: ["attack-disadvantage", "check-advantage", "save-wis-advantage"], b: ["attacked-with-advantage", "critical-within-5"], c: ["no-actions", "speed-zero", "fail-save-str"], d: ["save-disadvantage", "speed-half", "attacked-with-disadvantage", "check-disadvantage", "attack-advantage"], label: [] }, k = x => "hb-quay:condition:" + x;
  C.provide(key => { const id = key.split(":").pop(); return does[id] ? { name: "Own " + id, does: does[id] } : null; }); t.after(() => C.provide(null));
  const mode = o => C.d20(o).mode, save = (ability, ...self) => C.d20({ kind: "save", ability, self });
  assert.deepEqual([mode({ kind: "attack", self: [k("a")] }), mode({ kind: "check", self: [k("a")] }), save("wis", k("a")).mode, save("dex", k("a")).mode, C.d20({ kind: "attack", self: [k("a")] }).why], ["dis", "adv", "adv", null, "disadvantage: Own a"]);
  assert.equal(mode({ kind: "attack", self: [k("a"), "invisible"] }), null, "they cancel with the game's own"); assert.equal(mode({ kind: "attack", self: [k("a"), k("d")] }), null);
  const at = C.d20({ kind: "attack", self: [], target: [k("b")], near: true }); assert.deepEqual([at.mode, at.critical], ["adv", "target Own b within 5 feet"]); assert.equal(C.d20({ kind: "attack", self: [], target: [k("b")], near: false }).critical, null); assert.equal(mode({ kind: "attack", self: [], target: [k("d")] }), "dis");
  assert.deepEqual([C.d20({ kind: "attack", self: [k("c")] }).cannotAct, save("str", k("c")).autoFail, save("con", k("c")).autoFail, C.speed([k("c")], 30).speed, C.incapacitated([k("c")])], ["Own c", "Own c", null, 0, "Own c"]);
  assert.deepEqual([C.speed([k("d")], 35).speed, C.speed([k("d"), "exhaustion 2"], 30).speed, save("cha", k("d")).mode, mode({ kind: "initiative", self: [k("d")] }), C.d20({ kind: "death-save", self: [k("d")] }).mode], [17, 15, "dis", "dis", "dis"]);
  assert.ok(concentration.breaker([k("c")])); assert.equal(concentration.breaker([k("d")]), null);
  for (const nothing of [k("label"), k("gone"), "Own a"]) assert.deepEqual([C.d20({ kind: "attack", self: [nothing], target: [nothing] }).why, C.speed([nothing], 30).speed, C.incapacitated([nothing])], ["", 30, null], nothing);
});

test("on the page every word of a file is escaped, only the DM has buttons, and notes are on no player's sheet", () => {
  const key = "hb-quay:condition:tar", bad = '<img src=x onerror="alert(1)">', own = { name: bad, text: bad, does: ["Speed 0"] }, esc = s => String(s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"); let dm = true;
  const state = { ownConditions: { [key]: own }, tokens: [{ id: "t", sheetId: "s", conds: ["prone", key] }], peopleNotes: { s: bad } }, person = { key: "hb-quay:npc:ada", name: bad, race: bad, cls: bad, why: bad, collection: { id: "quay", version: bad, author: bad } };
  const ui = OwnContent({ state: () => state, catalog: () => (dm ? { homebrewConditions: [{ key, ...own }, { key: key + "-b", name: "Other", text: "", does: [] }], homebrewPeople: [person] } : {}), dm: () => dm, esc });
  const html = () => ui.chips(state.tokens[0]) + ui.sheet({ id: "s" }) + ui.options() + ui.panel(person); assert.ok(!html().includes("<img")); assert.equal((ui.chips(state.tokens[0]).match(/data-c=/g) || []).length, 2); assert.match(ui.sheet({ id: "s" }), /Notes for the DM only/); assert.match(ui.title(key), /Speed 0/); assert.equal(ui.name("prone"), "prone");
  dm = false; assert.doesNotMatch(ui.chips(state.tokens[0]), /data-c=/); assert.match(ui.chips(state.tokens[0]), /disabled/); assert.doesNotMatch(ui.sheet({ id: "s" }), /Notes for the DM/); assert.equal(ui.options(), "");
  assert.equal(ui.name("hb-quay:condition:long-gone"), "long gone", "one that nobody knows any more has a name still");
});
