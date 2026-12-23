// Run from repository root: node --test app/tests/play-derived-numbers.test.js
// A hero made with the guided builder is played with the numbers worked out from its build, on every screen:
//   the bonus of each roll is stored with the sheet (sheet.rolls) and read in one place (client/hero-cues.js derivedBonus)
//   the hero panel's ability buttons and the sheet's ability checks, saving throws and initiative show and roll them
//   the initiative tracker and the chat use the derived initiative
//   a cantrip with a saving throw has no attack roll and a damage button that rolls its dice
//   a Draconic Bloodline sorcerer speaks Draconic, and the sheet's "Long rest" restores hit points
// A hand-filled sheet keeps its own sums throughout.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const { deriveSheet, toLegacySheet, rollBonuses } = require("../engine/derive-sheet.js");
const BuildSheet = require("../engine/build-sheet.js");
const Cues = require("../client/hero-cues.js");
const Sync = require("../client/sheet-sync.js");
const Roles = require("../client/sheet-roles.js");
const Expedition = require("../client/expedition.js");

const app = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(app, rel), "utf8").replace(/\r/g, "");
const server = read("server.js");
const plain = v => JSON.parse(JSON.stringify(v));
const between = (text, from, to) => { const i = text.indexOf(from), j = to ? text.indexOf(to, i) : text.length; assert.ok(i >= 0 && j > i, "marker: " + from); return text.slice(i, j); };
const appRequire = p => require(path.resolve(app, p));
const srd = Object.fromEntries(["weapons", "armor", "gear", "tools", "packs", "magic-items", "spells", "feats", "conditions"].map(f => [f, JSON.parse(read("catalogs/srd-5.1/" + f + ".json"))]));
const catalogs = BuildSheet.catalogsFor(srd, []);
const derive = b => deriveSheet(b, catalogs);
const esc = v => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const ABIL = ["str", "dex", "con", "int", "wis", "cha"];

// ---------- the heroes ----------
const levels = (classId, n, extra = {}) => Array.from({ length: n }, (_, i) => ({ classId, ...(extra[i + 1] || {}) }));
const base = over => ({ version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } }, backgroundId: "acolyte", background: { languages: ["Giant", "Dwarvish"] },
  baseAbilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, advancement: levels("fighter", 1), subclasses: {}, ...over });
// Paladin 6, red dragonborn: Strength 18, Dexterity 10, Constitution 13, Intelligence 8, Wisdom 12, Charisma 16. Aura of Protection +3.
const paladin = () => base({ race: { id: "dragonborn", choices: { ancestry: ["red"] } }, baseAbilities: { str: 15, dex: 10, con: 13, int: 8, wis: 12, cha: 14 },
  advancement: levels("paladin", 6, { 4: { asi: { str: 1, cha: 1 } } }), subclasses: { paladin: "devotion" },
  choices: { skills: { paladin: ["Athletics", "Persuasion"] }, options: { paladin: { "fighting-style": ["defense"] } } }, equipment: ["chain-mail", "shield", "longsword"] });
// Lore bard 5, half-elf: Strength 8, Dexterity 15, Constitution 14, Intelligence 12, Wisdom 10, Charisma 19. Proficiency +3, so
// Jack of All Trades adds 1.
const bard = () => base({ race: { id: "half-elf", choices: { ability: ["dex", "con"], skill: ["Perception", "Stealth"], language: ["Dwarvish"] } }, baseAbilities: { str: 8, dex: 14, con: 13, int: 12, wis: 10, cha: 15 },
  advancement: levels("bard", 5, { 4: { asi: { cha: 2 } } }), subclasses: { bard: "lore" },
  choices: { skills: { bard: ["Deception", "Performance", "Persuasion"] }, tools: { bard: ["lute", "flute", "drum"] }, options: { bard: { expertise: ["Persuasion", "Deception"], skill: ["Arcana", "History", "Nature"] } } },
  equipment: ["leather", "rapier"], spells: ["vicious-mockery", "light", "cure-wounds", "healing-word"] });
// Life cleric 5, hill dwarf: Wisdom 18, so spell save DC 8 + 3 + 4 = 15.
const cleric = (n = 5) => base({ race: { id: "dwarf", subraceId: "hill-dwarf", choices: { tool: ["smiths-tools"] } }, baseAbilities: { str: 14, dex: 8, con: 13, int: 10, wis: 15, cha: 12 },
  advancement: levels("cleric", n, { 4: { asi: { wis: 2 } } }), subclasses: { cleric: "life" },
  choices: { skills: { cleric: ["Medicine", "Persuasion"] } }, equipment: ["chain-mail", "shield", "mace"], spells: ["sacred-flame", "guidance", "light"] });
const sorcerer = subclass => base({ baseAbilities: { str: 8, dex: 14, con: 13, int: 10, wis: 12, cha: 15 }, advancement: levels("sorcerer", 1), subclasses: subclass ? { sorcerer: subclass } : {},
  choices: { skills: { sorcerer: ["Arcana", "Insight"] }, options: subclass ? { sorcerer: { "dragon-ancestor": ["red"] } } : {} } });
// what the server stores for a build: the flat fields, with the hand-filled sheet's own parts around them
const stored = (id, name, build, extra) => ({ id, name, owner: "Player one", room: "/hall", hp: 10, death: { s: 0, f: 0 }, notes: "", ...toLegacySheet(derive(build), build), build, ...extra });
const hand = (id, extra) => ({ id, name: "Old Hand", owner: "Player one", room: "/hall", cls: "Fighter", level: 5, hp: 20, hpMax: 30, ac: 16, speed: 30,
  abil: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 }, saves: { str: true, con: true }, skills: { Athletics: 1, Perception: 1 },
  attacks: [{ name: "Longsword", hit: 6, dmg: "1d8+3 slashing" }], death: { s: 0, f: 0 }, ...extra });

// ---------- the engine ----------
test("a paladin 6 with Charisma 16: Aura of Protection is in every saving throw, and in no ability check", () => {
  const d = derive(paladin()), r = rollBonuses(d);
  assert.deepEqual(ABIL.map(k => d.abilities[k].score), [18, 10, 13, 8, 12, 16]);
  assert.equal(d.proficiencyBonus, 3);
  // modifier, +3 proficiency on Wisdom and Charisma, +3 aura on all six
  assert.deepEqual(r.saves, { str: 4 + 3, dex: 0 + 3, con: 1 + 3, int: -1 + 3, wis: 1 + 3 + 3, cha: 3 + 3 + 3 });
  assert.deepEqual(r.checks, { str: 4, dex: 0, con: 1, int: -1, wis: 1, cha: 3 });
  assert.deepEqual(d.checks, r.checks);
  assert.equal(r.init, 0);
  assert.deepEqual([r.skills.Athletics, r.skills.Persuasion, r.skills.Stealth], [4 + 3, 3 + 3, 0]);
  assert.equal(r.spell, 3 + 3);
  // one level earlier there is no aura
  const five = rollBonuses(derive({ ...paladin(), advancement: levels("paladin", 5, { 4: { asi: { str: 1, cha: 1 } } }) }));
  assert.deepEqual(five.saves, { str: 4, dex: 0, con: 1, int: -1, wis: 1 + 3, cha: 3 + 3 });
});

test("a Lore bard 5: Jack of All Trades adds half proficiency to checks without proficiency, initiative included, and to no saving throw", () => {
  const d = derive(bard()), r = rollBonuses(d);
  assert.deepEqual(ABIL.map(k => d.abilities[k].score), [8, 15, 14, 12, 10, 19]);
  assert.equal(d.proficiencyBonus, 3);
  assert.deepEqual(r.checks, { str: -1 + 1, dex: 2 + 1, con: 2 + 1, int: 1 + 1, wis: 0 + 1, cha: 4 + 1 }); // half of +3, rounded down
  assert.equal(r.init, 2 + 1);
  assert.equal(d.initiative, 3);
  assert.deepEqual(r.saves, { str: -1, dex: 2 + 3, con: 2, int: 1, wis: 0, cha: 4 + 3 });
  // a skill without proficiency gets the half, one with proficiency or expertise does not get it on top
  assert.deepEqual([r.skills.Athletics, r.skills.Perception, r.skills.Persuasion, r.skills.Arcana], [-1 + 1, 0 + 3, 4 + 6, 1 + 3]);
  // a level 1 bard has no Jack of All Trades yet
  const one = rollBonuses(derive({ ...bard(), advancement: levels("bard", 1), subclasses: {}, choices: { skills: { bard: ["Deception", "Performance", "Persuasion"] }, tools: { bard: ["lute", "flute", "drum"] } } }));
  assert.deepEqual([one.checks.str, one.init], [-1, 2]);
  // a bonus to initiative alone (a custom feat) and an item's bonus to saving throws are counted too
  const more = rollBonuses(derive({ ...bard(), feats: [{ id: "quick", name: "Quick", initiativeBonus: 5 }], equipment: ["leather", "rapier", { id: "cloak-of-protection", attuned: true }] }));
  assert.equal(more.init, 2 + 1 + 5);
  assert.deepEqual(more.saves, { str: 0, dex: 6, con: 3, int: 2, wis: 1, cha: 8 });
  assert.deepEqual(more.checks, r.checks);
});

test("the bonus of every roll is stored with the sheet, and read in one place", () => {
  const b = bard(), legacy = toLegacySheet(derive(b), b);
  assert.deepEqual(Object.keys(legacy.rolls), ["init", "saves", "checks", "skills", "spell"]);
  assert.deepEqual(legacy.rolls, rollBonuses(derive(b)));
  assert.equal(Object.keys(legacy.rolls.skills).length, 18);
  const s = { ...legacy, build: b };
  assert.deepEqual(ABIL.map(k => Cues.derivedBonus(s, "abil", k)), [0, 3, 3, 2, 1, 5]);
  assert.deepEqual(ABIL.map(k => Cues.derivedBonus(s, "save", k)), [-1, 5, 2, 1, 0, 7]);
  assert.deepEqual([Cues.derivedBonus(s, "init"), Cues.derivedBonus(s, "skill", "Athletics"), Cues.derivedBonus(s, "spell")], [3, 0, 7]);
  assert.equal(Cues.initMod(s), 3);
  // what the sheet does not carry is null, and the caller uses its own sum
  assert.deepEqual([Cues.derivedBonus(s, "skill", "Juggling"), Cues.derivedBonus(s, "atk", 0), Cues.derivedBonus(s, "save", "constructor"), Cues.derivedBonus(null, "init")], [null, null, null, null]);
  // a fighter casts no spells: no spell attack is stored
  assert.equal("spell" in toLegacySheet(derive(base()), base()).rolls, false);
  // a hand-filled sheet is not read this way, whatever it carries: its initiative is its Dexterity modifier
  const old = hand("legacy-01", { rolls: { init: 9, saves: { str: 9 }, checks: { str: 9 }, skills: {} } });
  assert.deepEqual([Cues.derivedBonus(old, "init"), Cues.derivedBonus(old, "save", "str"), Cues.initMod(old)], [null, null, 2]);
  assert.deepEqual([{ abil: { dex: 8 } }, { abil: { dex: 20 } }, {}, null].map(Cues.initMod), [-1, 5, 0, 0]);
  // a built sheet stored before the numbers were kept with it: the Dexterity modifier until it is derived again
  assert.equal(Cues.initMod({ ...s, rolls: undefined }), 2);
});

test("a cantrip with a saving throw: the attack row carries the save, and its damage text is dice and type", () => {
  const b = cleric(), row = toLegacySheet(derive(b), b).attacks.find(a => a.name === "Sacred Flame");
  assert.deepEqual(row, { name: "Sacred Flame", hit: 0, dmg: "2d8 radiant", save: { dc: 15, abil: "dex" } }); // two dice at level 5
  assert.deepEqual(toLegacySheet(derive(cleric(1)), cleric(1)).attacks.find(a => a.name === "Sacred Flame"), { name: "Sacred Flame", hit: 0, dmg: "1d8 radiant", save: { dc: 13, abil: "dex" } });
  const mock = toLegacySheet(derive(bard()), bard()).attacks.find(a => a.name === "Vicious Mockery");
  assert.deepEqual(mock, { name: "Vicious Mockery", hit: 0, dmg: "2d4 psychic", save: { dc: 8 + 3 + 4, abil: "wis" } });
  // a weapon and a cantrip with an attack roll have no save
  const all = toLegacySheet(derive(b), b).attacks;
  assert.deepEqual(all.filter(a => a.save).map(a => a.name), ["Sacred Flame"]);
  assert.deepEqual(Object.keys(all.find(a => a.name === "Mace")), ["name", "hit", "dmg"]);
});

test("what an attack row rolls: the dice, the damage type and the saving throw", () => {
  const info = Cues.attackInfo({ name: "Sacred Flame", hit: 0, dmg: "2d8 radiant", save: { dc: 15, abil: "dex" } });
  assert.deepEqual(info, { save: { dc: 15, abil: "dex" }, expr: "2d8", type: "radiant", typed: null });
  assert.equal(Cues.saveText(info.save), "Dex save, DC 15");
  // rows as they always were: the same dice the damage button rolled before
  const old = dmg => ((dmg || "").match(/^[\dd+\-\s]+/i) || [""])[0].replace(/\s/g, "").replace(/[+-]$/, "");
  for (const dmg of ["1d8+3 slashing", "1d8 + 3 slashing", "2d6", "4 bludgeoning", "1d10+3 force", "1d4-1 piercing", "", "fire", "1d6+ fire", " 1d12 slashing"]) {
    const x = Cues.attackInfo({ dmg });
    assert.deepEqual([x.expr, x.save, x.typed], [old(dmg), null, null], dmg);
  }
  assert.equal(Cues.attackInfo({ dmg: "1d8+3 slashing" }).type, "slashing");
  // a hand-typed row that starts with the DC (and a built sheet's row from before the save had its own field): the dice are found
  for (const [dmg, expr, type, typed] of [["DC 15 DEX 2d8 radiant", "2d8", "radiant", { dc: 15, abil: "dex" }], ["DC 13 WIS 1d4 psychic", "1d4", "psychic", { dc: 13, abil: "wis" }],
    ["dc 14 Dexterity save: 3d6+2 fire", "3d6+2", "fire", { dc: 14, abil: "dex" }], ["DC 12 1d6 cold", "1d6", "cold", { dc: 12, abil: "" }], ["DC15 con save, 2d10", "2d10", "", { dc: 15, abil: "con" }],
    ["DC 15 DEX", "", "", { dc: 15, abil: "dex" }]]) {
    const x = Cues.attackInfo({ dmg });
    assert.deepEqual([x.expr, x.type, x.typed, x.save], [expr, type, typed, null], dmg);
  }
  // a save field that is not one is ignored
  for (const save of [null, "dex", {}, { dc: 15 }, { dc: "x", abil: "dex" }, { dc: 15, abil: "luck" }, { dc: 0, abil: "dex" }]) assert.equal(Cues.attackInfo({ dmg: "1d8", save }).save, null);
  assert.deepEqual(Cues.attackInfo(null), { save: null, expr: "", type: "", typed: null });
});

test("a Draconic Bloodline sorcerer speaks Draconic; any other sorcerer does not gain it", () => {
  assert.ok(derive(sorcerer("draconic-bloodline")).languages.includes("Draconic"));
  assert.equal(derive(sorcerer(null)).languages.includes("Draconic"), false);
  // already known from the race: listed once
  const dragonborn = derive({ ...sorcerer("draconic-bloodline"), race: { id: "dragonborn", choices: { ancestry: ["red"] } } });
  assert.equal(dragonborn.languages.filter(x => x === "Draconic").length, 1);
});

// ---------- the server ----------
const MAPS = [{ url: "/hall", name: "Hall", cols: 20, width: 1000, height: 1000 }];
// the server's state, chat, dice, sheets, initiative and actions, with the d20 in the test's hands. sheets: what the state
// file held when the server started.
function game(sheets = []) {
  const state = { map: "/hall", sheets, tokens: [], init: {}, visits: {}, grid: {}, groups: [], chat: [], progress: {}, expedition: null,
    campaign: { round: 0, trust: 0, essences: [], clues: [], lockL: null }, encounterRolls: [], monsterCombatRolls: [] };
  const dice = [];
  const source = [between(server, "// ---------- what each screen may see", "// ---------- character sheets"), between(server, "const num =", "const CONDS ="),
    between(server, "state.sheets.forEach(healSheet);", "// lair note"), // what is done to the stored sheets when the server starts
    between(server, "function putSheetToken(", "let saveTimer"), between(server, "function tokenInitMod(", "// ---------- actions ----------"),
    between(server, "function act(a)", "// ---------- http ----------")].join("\n");
  const api = vm.runInNewContext(source + "\n({ act, cleanSheet })", {
    state, require: appRequire, save() {}, fs: { writeFileSync() {} }, path, DATA: "/test", GAME_DIR: "/test", CONDS: ["bloodied", "prone"], console, BuildSheet, deriveCatalogs: () => catalogs,
    crypto: { randomUUID: () => crypto.randomUUID(), randomBytes: n => crypto.randomBytes(n), randomInt: () => (dice.length ? dice.shift() : 10), createHash: (...x) => crypto.createHash(...x) },
    catalog: () => ({ maps: MAPS, monsters: [], doors: [] }), roomScenes: () => ({}), validMap: url => url === "/hall",
    heroUrl: sh => sh.token || "/letter/" + sh.name[0] + ".svg", d: () => 2, profileOf: () => ({}), lairTwists: () => [],
    Scaling: { build: () => ({ hp: 10, ac: 12, atk: 2, attacks: 1, dmg: "1d6", dc: 10 }) },
  });
  const dm = a => api.act({ ...a, role: "dm", who: "DM" });
  const player = (who, a) => api.act({ ...a, role: "player", who });
  const sheet = id => plain(state.sheets.find(s => s.id === id));
  return { state, dice, dm, player, sheet, cleanSheet: api.cleanSheet };
}
const sheetFor = (id, name, build, extra) => ({ id, name, hp: 999, build, ...extra });

test("the server stores the derived numbers on every save and patch of a built sheet, and none on a hand-filled sheet", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: sheetFor("hero-bard", "Lyra", bard()), owner: "Player one" });
  g.dm({ type: "sheet", sheet: hand("legacy-01"), owner: "Player one" });
  assert.deepEqual(g.sheet("hero-bard").rolls, rollBonuses(derive(bard())));
  assert.equal("rolls" in g.sheet("legacy-01"), false);
  // rolls sent by a screen are not taken: they are worked out
  g.player("Player one", { type: "sheet", sheet: { ...g.sheet("hero-bard"), rolls: { init: 99, saves: {}, checks: {}, skills: {} } } });
  assert.equal(g.sheet("hero-bard").rolls.init, 3);
  g.player("Player one", { type: "sheet", sheet: { ...g.sheet("legacy-01"), rolls: { init: 99 } } });
  assert.equal("rolls" in g.sheet("legacy-01"), false);
  // an ability score typed on the sheet (an override) moves the numbers that follow from it
  g.player("Player one", { type: "sheetPatch", id: "hero-bard", patch: { "override.abilities.dex": 20 } });
  assert.deepEqual([g.sheet("hero-bard").rolls.init, g.sheet("hero-bard").rolls.saves.dex, g.sheet("hero-bard").rolls.checks.dex], [5 + 1, 5 + 3, 5 + 1]);
  g.player("Player one", { type: "sheetPatch", id: "hero-bard", patch: { "override.abilities.dex": null } });
  assert.equal(g.sheet("hero-bard").rolls.init, 3);
  // the party's level up derives the sheet again: a paladin reaching level 6 gains the aura
  g.dm({ type: "sheet", sheet: sheetFor("hero-pal5", "Sera", { ...paladin(), advancement: levels("paladin", 5, { 4: { asi: { str: 1, cha: 1 } } }) }), owner: "Player two" });
  assert.equal(g.sheet("hero-pal5").rolls.saves.dex, 0);
  g.dm({ type: "levelUp" });
  assert.deepEqual([g.sheet("hero-pal5").level, g.sheet("hero-pal5").rolls.saves.dex, g.sheet("hero-pal5").rolls.saves.cha], [6, 3, 9]);
});

test("a built sheet stored before the numbers were kept with it is derived again when the server starts", () => {
  const before = { ...stored("hero-bard", "Lyra", bard(), { hp: 7, rev: 4, play: { used: { "slot:1": 2 } } }) };
  delete before.rolls;
  before.attacks = before.attacks.map(a => (a.save ? { name: a.name, hit: 0, dmg: "DC " + a.save.dc + " " + a.save.abil.toUpperCase() + " " + a.dmg } : a)); // as it was stored
  const old = hand("legacy-01"), g = game([plain(before), plain(old)]);
  const s = g.sheet("hero-bard");
  assert.deepEqual(s.rolls, rollBonuses(derive(bard())));
  assert.deepEqual(s.attacks.find(a => a.name === "Vicious Mockery"), { name: "Vicious Mockery", hit: 0, dmg: "2d4 psychic", save: { dc: 15, abil: "wis" } });
  assert.deepEqual([s.hp, s.rev, s.play, s.owner, s.room], [7, 4, { used: { "slot:1": 2 } }, "Player one", "/hall"], "play state and ownership stay");
  assert.deepEqual(g.sheet("legacy-01"), { ...plain(old), saves: { str: true, dex: false, con: true, int: false, wis: false, cha: false } }, "a hand-filled sheet is only made whole, as before: no numbers are added");
  // a build that can no longer be derived leaves its sheet as stored, and the server still starts
  const broken = { ...plain(before), id: "hero-oops", build: { ...bard(), advancement: [{ classId: "juggler" }] } };
  const errors = [], log = console.error; console.error = (...a) => errors.push(a.join(" "));
  try { assert.deepEqual(game([broken]).sheet("hero-oops"), plain(broken)); } finally { console.error = log; }
  assert.equal(errors.length, 1);
});

test("initiative: the tracker, the chat line and the player's own roll use the derived modifier of a built sheet", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: sheetFor("hero-bard", "Lyra", bard()), owner: "Player one" });
  g.dm({ type: "sheet", sheet: sheetFor("hero-quick", "Finn", { ...bard(), feats: [{ id: "quick", name: "Quick", initiativeBonus: 5 }] }), owner: "Player one" });
  g.dm({ type: "sheet", sheet: hand("legacy-01"), owner: "Player two" });
  for (const id of ["hero-bard", "hero-quick", "legacy-01"]) g.dm({ type: "place", id });
  assert.match(between(server, "function tokenInitMod(", "function initEntry("), /require\("\.\/client\/hero-cues\.js"\)\.initMod\(sh\)/);
  // the DM rolls for everyone: d20 10 each
  g.dm({ type: "initRoll", map: "/hall" });
  const order = () => plain(g.state.init["/hall"].order.map(o => [o.name, o.value, o.mod]));
  assert.deepEqual(order(), [["Finn", 18, 8], ["Lyra", 13, 3], ["Old Hand", 12, 2]]); // Dexterity +2 each; Jack of All Trades +1; the feat +5
  assert.ok(g.state.chat.some(e => e.text === "Initiative: Finn 18 (d20 10+8), Lyra 13 (d20 10+3), Old Hand 12 (d20 10+2)"), JSON.stringify(g.state.chat.map(e => e.text)));
  // the DM asks instead, and each player rolls: the server rolls d20 + the same modifier
  g.dm({ type: "initAsk", map: "/hall" });
  assert.deepEqual(order().map(o => o[2]), [8, 3, 2]);
  g.dice.push(4, 4);
  g.player("Player one", { type: "initMine", sheetId: "hero-bard" });
  let said = g.state.chat.at(-1);
  assert.deepEqual([said.label, said.roll.expr, said.roll.total], ["Lyra: Initiative", "1d20+3", 7]);
  g.player("Player two", { type: "initMine", sheetId: "legacy-01" });
  said = g.state.chat.at(-1);
  assert.deepEqual([said.label, said.roll.expr, said.roll.total], ["Old Hand: Initiative", "1d20+2", 6]);
  assert.deepEqual(order().filter(o => o[1] !== null), [["Lyra", 7, 3], ["Old Hand", 6, 2]]);
});

// Active effects put on at the table (server.js effectApply, engine/effects.js) change the rolls the server makes for a built
// hero on top of its derived numbers, and change nothing stored with the sheet.
test("an active effect adds to a built hero's derived rolls and initiative; the sheet's stored numbers stay as derived", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: sheetFor("hero-bard", "Lyra", bard()), owner: "Player one" });
  g.dm({ type: "place", id: "hero-bard" });
  const before = g.sheet("hero-bard"), token = g.state.tokens.find(t => t.sheetId === "hero-bard");
  const reply = g.dm({ type: "effectApply", tokenId: token.id, effect: { id: "blessing", name: "Blessing", duration: { kind: "rounds", rounds: 10 },
    operations: [{ kind: "add", stat: "saves", value: 1 }, { kind: "add", stat: "initiative", value: 2 }, { kind: "add", stat: "ac", value: 2 }] } });
  assert.deepEqual(plain(reply), { message: "Blessing is on Lyra." });
  // the hero panel rolls the derived saving throw (Dexterity +5): the server adds the effect and says so
  g.dice.push(10);
  g.player("Player one", { type: "roll", expr: "1d20+" + Cues.derivedBonus(before, "save", "dex"), label: "Lyra: Dexterity save" });
  const said = g.state.chat.at(-1);
  assert.deepEqual([said.roll.expr, said.roll.total, said.why], ["1d20+5+1", 16, "+1 effect Blessing"]);
  // initiative: the derived modifier (+3) and the effect (+2)
  g.dm({ type: "initRoll", map: "/hall" });
  assert.deepEqual(plain(g.state.init["/hall"].order.map(o => [o.name, o.value, o.mod])), [["Lyra", 15, 5]]);
  // nothing stored with the sheet moved: its rolls, AC and build are as derived
  assert.deepEqual(g.sheet("hero-bard"), before);
  assert.deepEqual(g.sheet("hero-bard").rolls, rollBonuses(derive(bard())));
});

test("attack rows on the server: a built sheet's saving-throw row is stored, and a hand-filled sheet's rows are cleaned as before", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: sheetFor("hero-cler", "Bryn", cleric()), owner: "Player one" });
  assert.deepEqual(g.sheet("hero-cler").attacks.find(a => a.name === "Sacred Flame"), { name: "Sacred Flame", hit: 0, dmg: "2d8 radiant", save: { dc: 15, abil: "dex" } });
  // a patch of something else keeps it
  g.player("Player one", { type: "sheetPatch", id: "hero-cler", patch: { notes: "x" } });
  assert.deepEqual(g.sheet("hero-cler").attacks.find(a => a.name === "Sacred Flame").save, { dc: 15, abil: "dex" });
  // hand-filled rows: name, hit and dmg as always; a well-formed save is kept, anything else is dropped
  const rows = [{ name: "Longsword", hit: 6, dmg: "1d8+3 slashing" }, { name: "Poison spray", hit: 0, dmg: "1d12 poison", save: { dc: 13.4, abil: "con", note: "x" } },
    { name: "A", hit: 1, dmg: "1d4", save: { dc: 99, abil: "dex" } }, { name: "B", hit: 1, dmg: "1d4", save: { dc: 12, abil: "luck" } }, { name: "C", hit: 1, dmg: "1d4", save: "dex" }, { name: "D", hit: 1, dmg: "DC 15 DEX 2d8 radiant" }];
  assert.deepEqual(plain(g.cleanSheet(hand("legacy-01", { attacks: rows })).attacks), [{ name: "Longsword", hit: 6, dmg: "1d8+3 slashing" }, { name: "Poison spray", hit: 0, dmg: "1d12 poison", save: { dc: 13, abil: "con" } },
    { name: "A", hit: 1, dmg: "1d4", save: { dc: 40, abil: "dex" } }, { name: "B", hit: 1, dmg: "1d4" }, { name: "C", hit: 1, dmg: "1d4" }, { name: "D", hit: 1, dmg: "DC 15 DEX 2d8 radiant" }]);
  g.player("Player one", { type: "sheet", sheet: hand("legacy-01", { attacks: rows }) });
  g.player("Player one", { type: "sheetPatch", id: "legacy-01", patch: { attacks: [...rows.slice(0, 2), { name: "Dagger", hit: 4, dmg: "1d4+2 piercing" }] } });
  assert.deepEqual(g.sheet("legacy-01").attacks, [{ name: "Longsword", hit: 6, dmg: "1d8+3 slashing" }, { name: "Poison spray", hit: 0, dmg: "1d12 poison", save: { dc: 13, abil: "con" } }, { name: "Dagger", hit: 4, dmg: "1d4+2 piercing" }]);
});

test("a long rest on the server: full hit points, no temporary ones, death saves cleared and every counter back", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: sheetFor("hero-cler", "Bryn", cleric()), owner: "Player one" });
  const max = g.sheet("hero-cler").hpMax;
  g.dm({ type: "sheetHp", id: "hero-cler", mode: "damage", amount: 30 });
  g.player("Player one", { type: "sheetPatch", id: "hero-cler", patch: { temp: 5, "death.f": 2, "play.used.slot:1": 3, "play.used.slot:3": 1 } });
  let s = g.sheet("hero-cler");
  assert.deepEqual([s.hp, s.temp, s.death, s.play], [max - 30, 5, { s: 0, f: 2 }, { used: { "slot:1": 3, "slot:3": 1 } }]);
  g.player("Player one", { type: "sheetRest", id: "hero-cler" });
  s = g.sheet("hero-cler");
  assert.deepEqual([s.hp, s.temp, s.death, s.play], [max, 0, { s: 0, f: 0 }, { used: {} }]);
});

// ---------- the player's hero panel ----------
const element = () => ({ hidden: true, innerHTML: "", value: "", textContent: "", className: "", dataset: {}, style: {}, handlers: {},
  addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
  querySelectorAll: () => [], querySelector: () => element(), appendChild() {}, contains: () => false, scrollIntoView() {} });
function panel(sheets, playing) {
  const appJs = read("client/app.js"), playerJs = read("client/player.js"), sheetJs = read("client/sheet.js");
  const elements = {}, sent = [], logged = [], store = { "dvtt-play": playing };
  const state = { map: "/hall", grid: {}, groups: [], campaign: { round: 1 }, sheets, tokens: sheets.map(s => ({ id: "t-" + s.id, sheetId: s.id, map: "/hall", kind: "player", name: s.name })), init: {} };
  const ctx = vm.createContext({
    $: sel => elements[sel] || (elements[sel] = element()),
    document: { body: { classList: { toggle() {} } }, activeElement: null, querySelectorAll: () => [], createElement: element },
    state, catalog: { maps: MAPS, monsters: [] }, me: { name: "Player one", role: "player" }, users: [], sel: null, authMode: "protected",
    SheetRoles: Roles, HeroCues: Cues, SheetSync: Sync, Expedition, esc, structuredClone, console,
    endMyTurn() {}, localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    isDM: () => false, phone: () => false, send: a => { sent.push(plain(a)); return Promise.resolve({ ok: true }); },
    renderMap() {}, renderMonster() {}, renderInit() {}, renderStory() {}, renderTokCard() {}, renderClock() {}, renderRoomJump() {}, renderEncounterControls() {},
    renderMonsterCombat() {}, renderLairGroups() {}, renderLairCombatGuide() {}, renderSheets() {}, addLog() {}, alertLog: t => logged.push(t), openSheet() {}, heroWizard() {}, confirm: () => true,
    setTimeout: () => 0, clearTimeout() {}, toldPlaying: null,
  });
  vm.runInContext([
    between(sheetJs, "const ABILS =", "const newId"), // the page's own names, modifier and proficiency sums
    between(appJs, "function playing()", "// ---------- join ----------"),
    between(playerJs, "let mhSave", "// three questions, then you are playing."),
    between(playerJs, "function toast(", "const renderSheetsBase"),
  ].join("\n"), ctx);
  vm.runInContext("toast = () => {}", ctx);
  const box = ctx.$("#myHero");
  const draw = () => { vm.runInContext("renderMyHero()", ctx); return box.innerHTML; };
  const click = data => box.handlers.click.forEach(fn => fn({ target: { closest: () => ({ dataset: data }) }, currentTarget: box }));
  const buttons = () => Object.fromEntries([...draw().matchAll(/<button data-abil="(\w+)">\w+ <b>([+-]\d+)<\/b>/g)].map(m => [m[1], m[2]]));
  return { ctx, sent, logged, draw, click, buttons };
}
const signed = n => (n >= 0 ? "+" : "") + n;

test("the hero panel shows and rolls the derived checks and saving throws of a built hero", () => {
  for (const [name, build] of [["Sera", paladin()], ["Lyra", bard()]]) {
    const r = rollBonuses(derive(build)), p = panel([stored("hero-0001", name, build)], "hero-0001");
    assert.deepEqual(p.buttons(), Object.fromEntries(ABIL.map(k => [k, signed(r.checks[k])])), name + ": checks");
    for (const k of ABIL) p.click({ abil: k });
    assert.deepEqual(p.sent.map(a => a.expr), ABIL.map(k => "1d20" + signed(r.checks[k])), name);
    assert.equal(p.sent[1].label, name + ": Dexterity check");
    p.sent.length = 0;
    p.click({ a: "modeSave" });
    assert.deepEqual(p.buttons(), Object.fromEntries(ABIL.map(k => [k, signed(r.saves[k])])), name + ": saving throws");
    for (const k of ABIL) p.click({ abil: k });
    assert.deepEqual(p.sent.map(a => a.expr), ABIL.map(k => "1d20" + signed(r.saves[k])), name);
    assert.equal(p.sent[5].label, name + ": Charisma save");
  }
  // the numbers themselves: the paladin's aura on a saving throw without proficiency, the bard's half proficiency on a check
  const pal = panel([stored("hero-0001", "Sera", paladin())], "hero-0001");
  assert.equal(pal.buttons().dex, "+0");
  pal.click({ a: "modeSave" });
  assert.deepEqual(pal.buttons(), { str: "+7", dex: "+3", con: "+4", int: "+2", wis: "+7", cha: "+9" });
  assert.deepEqual(panel([stored("hero-0001", "Lyra", bard())], "hero-0001").buttons(), { str: "+0", dex: "+3", con: "+3", int: "+2", wis: "+1", cha: "+5" });
});

test("the hero panel of a hand-filled hero keeps its own sums: the modifier, plus proficiency on a ticked saving throw", () => {
  const p = panel([hand("legacy-01")], "legacy-01"); // level 5: proficiency +3
  assert.deepEqual(p.buttons(), { str: "+3", dex: "+2", con: "+2", int: "+0", wis: "+1", cha: "-1" });
  p.click({ abil: "str" });
  assert.deepEqual(p.sent.pop(), { type: "roll", expr: "1d20+3", adv: "", label: "Old Hand: Strength check" });
  p.click({ a: "modeSave" });
  assert.deepEqual(p.buttons(), { str: "+6", dex: "+2", con: "+5", int: "+0", wis: "+1", cha: "-1" });
  p.click({ abil: "con" });
  assert.deepEqual(p.sent.pop(), { type: "roll", expr: "1d20+5", adv: "", label: "Old Hand: Constitution save" });
  // its practice initiative roll is the Dexterity modifier; a built hero's is the derived initiative
  p.ctx.state.tokens = [];
  p.click({ a: "init" });
  assert.deepEqual(p.sent.pop(), { type: "roll", expr: "1d20+2", adv: "", label: "Old Hand: Initiative" });
  const b = panel([stored("hero-0001", "Lyra", bard())], "hero-0001");
  b.ctx.state.tokens = [];
  b.click({ a: "init" });
  assert.deepEqual(b.sent.pop(), { type: "roll", expr: "1d20+3", adv: "", label: "Lyra: Initiative" });
});

test("the hero panel: a saving-throw cantrip has no attack button, says who rolls what, and its damage button rolls the dice", () => {
  const p = panel([stored("hero-0001", "Bryn", cleric())], "hero-0001"), html = p.draw(), s = p.ctx.state.sheets[0];
  const i = s.attacks.findIndex(a => a.name === "Sacred Flame"), mace = s.attacks.findIndex(a => a.name === "Mace");
  assert.ok(html.includes(`<b>Sacred Flame: <small>target rolls a Dex save, DC 15</small></b>`), html.match(/Sacred Flame[^]{0,200}/)[0]);
  assert.ok(html.includes(`<button data-dmg="${i}" class="mh-wide">Damage 2d8 radiant</button>`));
  assert.equal(html.includes(`data-atk="${i}"`), false, "no attack roll for a saving throw");
  assert.ok(html.includes(`<button data-atk="${mace}">Attack +5</button><button data-dmg="${mace}">Damage 1d6+2</button>`), "a weapon is as before");
  assert.match(html, /A spell with a saving throw has no attack roll/);
  p.click({ dmg: String(i) });
  assert.deepEqual(p.sent.pop(), { type: "roll", expr: "2d8", label: "Bryn: Sacred Flame damage (radiant; Dex save, DC 15)" });
  p.click({ dmg: String(mace) });
  assert.deepEqual(p.sent.pop(), { type: "roll", expr: "1d6+2", label: "Bryn: Mace damage" });
  // a hand-filled hero: rows as before, and a row typed with its DC first now rolls its dice
  const old = panel([hand("legacy-01", { attacks: [{ name: "Longsword", hit: 6, dmg: "1d8+3 slashing" }, { name: "Sacred Flame", hit: 0, dmg: "DC 15 DEX 2d8 radiant" }, { name: "Net", hit: 4, dmg: "" }] })], "legacy-01");
  const oldHtml = old.draw();
  assert.ok(oldHtml.includes(`<button data-atk="0">Attack +6</button><button data-dmg="0">Damage 1d8+3</button>`));
  assert.ok(oldHtml.includes(`<button data-atk="1">Attack +0</button><button data-dmg="1">Damage 2d8</button>`));
  assert.equal(/A spell with a saving throw/.test(oldHtml), false);
  old.click({ dmg: "0" });
  assert.deepEqual(old.sent.pop(), { type: "roll", expr: "1d8+3", label: "Old Hand: Longsword damage" });
  old.click({ dmg: "1" });
  assert.deepEqual(old.sent.pop(), { type: "roll", expr: "2d8", label: "Old Hand: Sacred Flame damage" });
  old.click({ dmg: "2" });
  assert.equal(old.sent.length, 0);
  assert.match(old.logged.pop(), /no damage dice yet/);
});

// ---------- the sheet screen ----------
function sheetPage(sheets, more = {}) {
  const elements = {}, sent = [], toasts = [];
  const ctx = vm.createContext({
    $: sel => elements[sel] || (elements[sel] = element()),
    document: { querySelectorAll: () => [], querySelector: () => null, createElement: element, activeElement: null },
    state: { map: "/hall", sheets, tokens: [] }, catalog: { maps: MAPS }, me: { name: "Player one", role: "player" }, users: [],
    SheetRoles: Roles, SheetSync: Sync, HeroCues: Cues, esc, isDM: () => false, playing: () => null, localStorage: { getItem: () => null, setItem() {} },
    send: a => { sent.push(plain(a)); return Promise.resolve({ ok: true, status: 204 }); }, toast: t => toasts.push(t), alertLog() {},
    structuredClone, console, Promise, setTimeout: () => 0, clearTimeout() {}, ...more,
  });
  vm.runInContext(read("client/standard-sheet.js"), ctx); // the drawing of the sheet
  vm.runInContext(read("client/sheet.js"), ctx);
  const body = ctx.$("#sheetBody");
  return { ctx, sent, toasts, body,
    open: id => vm.runInContext("openSheet", ctx)(id), cur: () => vm.runInContext("cur", ctx), bonus: key => vm.runInContext("bonus", ctx)(key),
    click: target => Promise.all(body.handlers.click.map(fn => fn({ target: { dataset: {}, ...target } }))) };
}

test("the sheet of a built hero: ability checks, saving throws, skills and initiative are the derived numbers", async () => {
  const b = bard(), r = rollBonuses(derive(b)), p = sheetPage([stored("hero-0001", "Lyra", b), hand("legacy-01")]);
  p.open("hero-0001");
  assert.deepEqual(ABIL.map(k => p.bonus("abil:" + k)), [0, 3, 3, 2, 1, 5], "Jack of All Trades is in the plain ability checks");
  assert.deepEqual(ABIL.map(k => p.bonus("save:" + k)), ABIL.map(k => r.saves[k]));
  assert.deepEqual([p.bonus("init"), p.bonus("skill:Athletics"), p.bonus("skill:Persuasion"), p.bonus("spell")], [3, 0, 10, 7]);
  await p.click({ dataset: { roll: "abil:str" } });
  assert.deepEqual(p.sent.pop(), { type: "roll", expr: "1d20+0", adv: "", label: "Lyra: Strength check" });
  await p.click({ dataset: { roll: "init" } });
  assert.deepEqual(p.sent.pop(), { type: "roll", expr: "1d20+3", adv: "", label: "Lyra: Initiative" });
  // the paladin's aura, on the sheet as on the panel
  const pal = sheetPage([stored("hero-0002", "Sera", paladin())]);
  pal.open("hero-0002");
  assert.deepEqual(ABIL.map(k => pal.bonus("save:" + k)), [7, 3, 4, 2, 7, 9]);
  assert.deepEqual(ABIL.map(k => pal.bonus("abil:" + k)), [4, 0, 1, -1, 1, 3]);
  // with the builder loaded, its numbers (which count what was typed a moment ago) come first
  const live = sheetPage([stored("hero-0001", "Lyra", b)], { Builder: { bonus: (s, kind) => (kind === "init" ? 11 : null), decorateSheet() {}, refreshCounters() {} } });
  live.open("hero-0001");
  assert.deepEqual([live.bonus("init"), live.bonus("abil:str")], [11, 0]);
  // a hand-filled sheet: the modifier, proficiency where ticked, Dexterity for initiative
  p.open("legacy-01");
  assert.deepEqual(ABIL.map(k => p.bonus("abil:" + k)), [3, 2, 2, 0, 1, -1]);
  assert.deepEqual(ABIL.map(k => p.bonus("save:" + k)), [6, 2, 5, 0, 1, -1]);
  assert.deepEqual([p.bonus("init"), p.bonus("skill:Athletics"), p.bonus("skill:Stealth"), p.bonus("atk:0")], [2, 6, 2, 6]);
});

test("the sheet: a saving-throw row has no Hit button, and Dmg rolls its dice with the damage type and the save in the label", async () => {
  const p = sheetPage([stored("hero-0001", "Bryn", cleric()), hand("legacy-01", { attacks: [{ name: "Longsword", hit: 6, dmg: "1d8+3 slashing" }, { name: "Sacred Flame", hit: 0, dmg: "DC 15 DEX 2d8 radiant" }] })]);
  p.open("hero-0001");
  const s = p.cur(), i = s.attacks.findIndex(a => a.name === "Sacred Flame"), mace = s.attacks.findIndex(a => a.name === "Mace"), html = p.body.innerHTML;
  assert.match(html, /<span class="atk-save"[^>]*>target rolls a Dex save, DC 15<\/span>/);
  assert.equal(html.includes(`data-roll="atk:${i}"`), false);
  assert.ok(html.includes(`data-roll="dmg:${i}"`) && html.includes(`data-roll="atk:${mace}"`) && html.includes(`data-roll="dmg:${mace}"`));
  await p.click({ dataset: { roll: "dmg:" + i } });
  assert.deepEqual(p.sent.pop(), { type: "roll", expr: "2d8", adv: "", label: "Bryn: Sacred Flame damage (radiant; Dex save, DC 15)" });
  await p.click({ dataset: { roll: "atk:" + i } }); // a click that reaches it anyway rolls nothing
  assert.equal(p.sent.length, 0);
  assert.match(p.toasts.pop(), /No attack roll: the target rolls a Dex save, DC 15/);
  await p.click({ dataset: { roll: "atk:" + mace } });
  assert.deepEqual(p.sent.pop(), { type: "roll", expr: "1d20+5", adv: "", label: "Bryn: Mace to hit" });
  // a hand-filled sheet: both buttons on every row as before; the row typed with its DC first now rolls its dice
  p.open("legacy-01");
  assert.equal((p.body.innerHTML.match(/data-roll="atk:/g) || []).length, 2);
  assert.equal(p.body.innerHTML.includes("atk-save"), false);
  await p.click({ dataset: { roll: "dmg:0" } });
  assert.deepEqual(p.sent.pop(), { type: "roll", expr: "1d8+3", adv: "", label: "Old Hand: Longsword damage" });
  await p.click({ dataset: { roll: "atk:0" } });
  assert.deepEqual(p.sent.pop(), { type: "roll", expr: "1d20+6", adv: "", label: "Old Hand: Longsword to hit" });
  await p.click({ dataset: { roll: "dmg:1" } });
  assert.deepEqual(p.sent.pop(), { type: "roll", expr: "2d8", adv: "", label: "Old Hand: Sacred Flame damage" });
});

test("the sheet's \"Long rest: get everything back\" is the hero panel's long rest: hit points come back too", () => {
  // the builder's part of the sheet, with the page around it stood in
  const sent = [], calls = [], newChar = { onclick: () => {} };
  const ctx = vm.createContext({
    BuilderCore: { esc }, BuilderSpells: { rest: () => { throw new Error("the counters alone are not what a long rest sends"); }, useCounter: (play, derived, key, d) => ({ used: { [key]: d } }), countersHtml: () => "" },
    BuilderEquipment: {}, SheetSync: Sync, HeroCues: Cues, DiabolicEngine: { derive: { rollBonuses }, buildSheet: BuildSheet },
    document: { querySelector: sel => (sel === "#newChar" ? newChar : null) }, heroWizard() {}, isDM: () => false, me: { name: "Player one" }, console,
    send: a => { sent.push(plain(a)); return Promise.resolve({ ok: true }); }, flush: () => calls.push("flush"), drawSheet: () => calls.push("draw"), changed: (...paths) => calls.push(paths),
  });
  vm.runInContext(read("client/builder.js"), ctx);
  const Builder = vm.runInContext("Builder", ctx);
  const s = stored("hero-0001", "Bryn", cleric(), { hp: 3, temp: 4, death: { s: 1, f: 2 }, play: { used: { "slot:1": 2 } } });
  assert.equal(Builder.sheetClick({ id: "", dataset: { trkRest: "long" } }, s), true);
  assert.deepEqual([s.hp, s.temp, s.death, s.play], [s.hpMax, 0, { s: 0, f: 0 }, { used: {} }]);
  assert.deepEqual(sent, [{ type: "sheetRest", id: "hero-0001" }]);
  assert.deepEqual(calls, ["flush", "draw"], "what was typed goes first; then the sheet is drawn with the new hit points");
  // a hand-filled sheet has no such button, and a click is not taken here
  assert.equal(Builder.sheetClick({ id: "", dataset: { trkRest: "long" } }, hand("legacy-01")), false);
  assert.equal(sent.length, 1);
  // the button is still there, and says what it does
  assert.match(read("client/builder-spells.js"), /data-trk-rest="long" title="[^"]*full hit points[^"]*">Long rest: get everything back</);
});
