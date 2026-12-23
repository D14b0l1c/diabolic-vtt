// Run from repository root: node --test app/tests/sheet-sync.test.js
// One sheet, several screens. A screen sends the fields its user changed (a patch) and hit points by amount; the server applies
// them to the sheet as it is now. A whole-sheet save from an older revision keeps the server's play state. An open sheet takes
// in what others changed, except the field being typed in.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const Sync = require("../client/sheet-sync.js");
const Roles = require("../client/sheet-roles.js");
const BuildSheet = require("../engine/build-sheet.js");

const app = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(app, f), "utf8").replace(/\r/g, "");
const server = read("server.js");
const plain = v => JSON.parse(JSON.stringify(v));
const between = (from, to) => { const i = server.indexOf(from), j = server.indexOf(to, i); assert.ok(i >= 0 && j > i, "marker: " + from); return server.slice(i, j); };
const appRequire = p => require(path.resolve(app, p));
const { actionHeaders, said } = require("./server-test-kit.js"); // actions carry the sender's connection, as the page sends them
const srd = Object.fromEntries(["weapons", "armor", "gear", "tools", "packs", "magic-items", "spells", "feats", "conditions"].map(f => [f, JSON.parse(read("catalogs/srd-5.1/" + f + ".json"))]));
const catalogs = BuildSheet.catalogsFor(srd, []);

// the server's sheet and action code, run against a small game
function game() {
  const state = { map: "/hall", sheets: [], tokens: [], init: {}, visits: {}, grid: {}, groups: [], campaign: {}, expedition: null, chat: [],
    encounterRolls: [], monsterCombatRolls: [] };
  const said = [];
  const act = vm.runInNewContext([between("const num =", "const CONDS ="), between("function act(a)", "// ---------- http ----------")].join("\n") + "\nact", {
    state, crypto, require: appRequire, save() {}, broadcastState() {}, broadcast() {}, chat: e => said.push(e), console,
    fs: { writeFileSync() {} }, path, DATA: "/test", GAME_DIR: "/test", BuildSheet, deriveCatalogs: () => catalogs,
    catalog: () => ({ maps: [{ url: "/hall", name: "Hall" }], monsters: [], doors: [] }), validMap: url => url === "/hall",
    heroUrl: sh => sh.token || "/letter/" + sh.name[0] + ".svg",
    putSheetToken(sh, map) { if (!state.tokens.some(t => t.sheetId === sh.id)) state.tokens.push({ id: "tok-" + sh.id, sheetId: sh.id, kind: "player", hidden: false, map, owner: sh.owner }); },
  });
  const dm = a => act({ ...a, role: "dm", who: "DM" });
  const player = (who, a) => act({ ...a, role: "player", who });
  const sheet = id => state.sheets.find(s => s.id === id);
  return { state, said, dm, player, sheet, copy: id => plain(sheet(id)) };
}
const hero = (id, extra) => ({ id, name: "Test Hero", cls: "Fighter", level: 1, hp: 9, hpMax: 12, ac: 16, speed: 30, hitDice: "1d10",
  abil: { str: 15, dex: 13, con: 14, int: 10, wis: 12, cha: 8 }, saves: { str: true, con: true }, skills: { Athletics: 1 },
  attacks: [{ name: "Longsword", hit: 4, dmg: "1d8+2 slashing" }], death: { s: 0, f: 0 }, notes: "", ...extra });
const fighter = extra => ({ version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } }, backgroundId: "acolyte", background: { languages: ["Dwarvish", "Giant"] },
  baseAbilities: { str: 15, dex: 13, con: 14, int: 10, wis: 12, cha: 8 }, advancement: [{ classId: "fighter" }],
  choices: { skills: { fighter: ["Athletics", "Perception"] }, options: { fighter: { "fighting-style": ["defense"] } } },
  equipment: ["chain-mail", "shield", "longsword"], ...extra });

// ---------- the reported steps, on the server ----------
test("a note typed on a sheet that is behind does not bring back hit points the DM took away", () => {
  for (const [label, make] of [["hand-filled", () => hero("hero-001")], ["built", () => ({ ...hero("hero-001"), build: fighter() })]]) {
    const g = game();
    g.dm({ type: "sheet", sheet: make(), owner: "Player one" });
    g.player("Player one", { type: "sheetPatch", id: "hero-001", patch: { hp: 9 } });
    const open = g.copy("hero-001"); // the player opens the sheet and clicks into Notes: HP 9
    assert.equal(open.hp, 9, label);
    g.dm({ type: "sheetHp", id: "hero-001", mode: "damage", amount: 4 }); // the DM applies 4 damage
    assert.equal(g.sheet("hero-001").hp, 5, label);
    g.player("Player one", { type: "sheetPatch", id: "hero-001", patch: { notes: "x" } }); // the player types one character
    assert.deepEqual([g.sheet("hero-001").hp, g.sheet("hero-001").notes], [5, "x"], label + ": the note is saved, the damage stays");
    // the same screen sending its whole, older sheet (a client from before patches): the play state on the server is kept
    const answer = g.player("Player one", { type: "sheet", sheet: { ...open, notes: "xy" } });
    assert.deepEqual([g.sheet("hero-001").hp, g.sheet("hero-001").notes], [5, "xy"], label);
    assert.deepEqual(plain(answer), { stale: true, id: "hero-001", rev: g.sheet("hero-001").rev, kept: Sync.PLAY_FIELDS }, label + ": the sender is told to refresh");
  }
});

test("hit points by amount: two taps at the same moment both count, temporary hit points go first, healing stops at the maximum", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: hero("hero-001", { hp: 8 }), owner: "Player one" });
  // two tabs of one player, both still showing 8
  g.player("Player one", { type: "sheetHp", id: "hero-001", mode: "damage", amount: 1 });
  g.player("Player one", { type: "sheetHp", id: "hero-001", mode: "damage", amount: 1 });
  assert.equal(g.sheet("hero-001").hp, 6, "8 becomes 6, not 7");
  // a player's tap and the DM's damage together
  g.player("Player one", { type: "sheetHp", id: "hero-001", mode: "damage", amount: 2 });
  g.dm({ type: "sheetHp", id: "hero-001", mode: "damage", amount: 3 });
  assert.equal(g.sheet("hero-001").hp, 1);
  g.player("Player one", { type: "sheetPatch", id: "hero-001", patch: { temp: 5 } });
  g.dm({ type: "sheetHp", id: "hero-001", mode: "damage", amount: 3 });
  assert.deepEqual([g.sheet("hero-001").hp, g.sheet("hero-001").temp], [1, 2], "temporary hit points take it first");
  g.dm({ type: "sheetHp", id: "hero-001", mode: "damage", amount: 6 });
  assert.deepEqual([g.sheet("hero-001").hp, g.sheet("hero-001").temp], [-3, 0], "a sheet may go below 0, as it could before");
  g.player("Player one", { type: "sheetPatch", id: "hero-001", patch: { "death.f": 2 } });
  g.player("Player one", { type: "sheetHp", id: "hero-001", mode: "heal", amount: 4 });
  assert.deepEqual([g.sheet("hero-001").hp, plain(g.sheet("hero-001").death)], [4, { s: 0, f: 0 }], "healing starts from 0 and clears the death saves");
  g.player("Player one", { type: "sheetHp", id: "hero-001", mode: "heal", amount: 500 });
  assert.equal(g.sheet("hero-001").hp, 12, "never above the maximum");
  for (const bad of [{ amount: 0 }, { amount: -2 }, { amount: 1.5 }, { amount: 1000 }, { amount: "three" }, { mode: "set" }, { id: "nobody" }])
    assert.throws(() => g.player("Player one", { type: "sheetHp", id: "hero-001", mode: "damage", amount: 1, ...bad }), JSON.stringify(bad));
  assert.equal(g.sheet("hero-001").hp, 12);
});

test("a long rest is one request: full hit points, no temporary ones, death saves cleared", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: hero("hero-001", { hp: 0, temp: 3, death: { s: 2, f: 1 } }), owner: "Player one" });
  const rev = g.sheet("hero-001").rev;
  g.player("Player one", { type: "sheetRest", id: "hero-001" });
  assert.deepEqual(plain([g.sheet("hero-001").hp, g.sheet("hero-001").temp, g.sheet("hero-001").death, g.sheet("hero-001").rev]), [12, 0, { s: 0, f: 0 }, rev + 1]);
});

// ---------- patches ----------
test("a patch changes the named fields and nothing else, and is cleaned like a whole sheet", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: hero("hero-001"), owner: "Player one" });
  const before = g.copy("hero-001");
  g.player("Player two", { type: "sheetPatch", id: "hero-001", patch: { name: "Renamed <b>", "abil.str": 99, "saves.dex": true, "skills.Stealth": 2, "death.s": 7, conditions: "prone",
    attacks: [{ name: "Longsword", hit: 5, dmg: "1d8+3" }, { name: "Dagger", hit: "x", dmg: "1d4" }], insp: 1, spellAbil: "wis", hpMax: 0 } });
  const s = g.copy("hero-001");
  assert.deepEqual([s.name, s.abil.str, s.saves.dex, s.skills.Stealth, s.death.s, s.conditions, s.insp, s.spellAbil, s.hpMax],
    ["Renamed <b>", 30, true, 2, 3, "prone", true, "wis", 1], "numbers are brought into range as on any save");
  assert.deepEqual(s.attacks, [{ name: "Longsword", hit: 5, dmg: "1d8+3" }, { name: "Dagger", hit: 0, dmg: "1d4" }]);
  // everything not named is exactly as it was: owner, room, the other abilities, saves and skills, hit points
  for (const k of ["owner", "room", "hp", "temp", "ac", "speed", "level", "cls", "notes", "hitDice"]) assert.deepEqual(s[k], before[k], k);
  assert.deepEqual([s.abil.dex, s.saves.str, s.skills.Athletics, s.death.f], [13, true, 1, 0]);
  assert.equal(s.rev, before.rev + 1);
  assert.equal(g.state.sheets.length, 1);
});

test("two people patching different fields of one sheet at the same time both keep their change", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: hero("hero-001"), owner: "Player one" });
  g.player("Player one", { type: "sheetPatch", id: "hero-001", patch: { notes: "my note" } });
  g.dm({ type: "sheetPatch", id: "hero-001", patch: { conditions: "poisoned" } });
  g.player("Player one", { type: "sheetPatch", id: "hero-001", patch: { inventory: "rope" } });
  const s = g.sheet("hero-001");
  assert.deepEqual([s.notes, s.conditions, s.inventory], ["my note", "poisoned", "rope"]);
});

test("a patch is refused, and nothing is stored, when it names an unknown field or sheet", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: hero("hero-001"), owner: "Player one" });
  const before = g.copy("hero-001");
  for (const patch of [{ owner: "Mallory" }, { room: "/lair" }, { id: "other-id-1" }, { rev: 99 }, { "abil.luck": 20 }, { "skills.__proto__": 1 }, { __proto__: null, "skills.a.b": 1 },
    { build: {} }, { classes: [] }, { "attacks.0.hit": 9 }, { notes: "fine", nonsense: 1 }, { attacks: "none" }, [], "text", null])
    assert.throws(() => g.player("Player one", { type: "sheetPatch", id: "hero-001", patch }), JSON.stringify(patch));
  assert.throws(() => g.player("Player one", { type: "sheetPatch", id: "nobody-here", patch: { notes: "x" } }), /no longer in the game/);
  assert.deepEqual(g.copy("hero-001"), before);
  assert.equal(g.player("Player one", { type: "sheetPatch", id: "hero-001", patch: {} }), undefined, "an empty patch changes nothing");
  assert.equal(g.sheet("hero-001").rev, before.rev);
  assert.equal(({}).polluted, undefined);
});

test("who a sheet is for stays the DM's to set, by patch as by whole sheet; a token follows the reassignment", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: hero("hero-001"), owner: "Player one" });
  g.dm({ type: "sheet", sheet: hero("pet-0001", { name: "Wolf", role: "npc", companionOf: "hero-001" }) });
  g.player("Player one", { type: "sheetPatch", id: "hero-001", patch: { role: "monster", notes: "n" }, owner: "Player two" });
  assert.deepEqual([g.sheet("hero-001").role, g.sheet("hero-001").owner, g.sheet("hero-001").notes], [undefined, "Player one", "n"]);
  g.player("Player one", { type: "sheetPatch", id: "pet-0001", patch: { role: "", companionOf: "" } });
  assert.deepEqual([g.sheet("pet-0001").role, g.sheet("pet-0001").companionOf], ["npc", "hero-001"], "a companion stays a companion");
  // the DM: hero -> monster (its token is hidden), then to another player as a hero again
  g.dm({ type: "sheetPatch", id: "hero-001", patch: { role: "monster", companionOf: "" }, owner: "DM" });
  const t = g.state.tokens.find(t => t.sheetId === "hero-001");
  assert.deepEqual([g.sheet("hero-001").role, g.sheet("hero-001").owner, t.kind, t.hidden], ["monster", "DM", Roles.tokenFor({ role: "monster" }).kind, true]);
  g.dm({ type: "sheetPatch", id: "hero-001", patch: { role: "", companionOf: "" }, owner: "Player two" });
  assert.deepEqual([g.sheet("hero-001").role, g.sheet("hero-001").owner, t.kind, t.hidden, t.owner], [undefined, "Player two", "player", false, "Player two"]);
  // the DM handing a hero over without touching anything else
  g.dm({ type: "sheetPatch", id: "hero-001", patch: {}, owner: "Player one" });
  assert.equal(g.sheet("hero-001").owner, "Player one");
});

test("companion, NPC and monster sheets take patches and hit points by amount like a hero's", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: hero("hero-001"), owner: "Player one" });
  g.dm({ type: "sheet", sheet: hero("pet-0001", { name: "Wolf", role: "npc", companionOf: "hero-001", hp: 11, hpMax: 11 }) });
  g.dm({ type: "sheet", sheet: hero("mon-0001", { name: "Brute", role: "monster", hp: 30, hpMax: 30 }) });
  const open = g.copy("pet-0001"); // the player has the companion's sheet open
  g.dm({ type: "sheetHp", id: "pet-0001", mode: "damage", amount: 4 });
  g.player("Player one", { type: "sheetPatch", id: "pet-0001", patch: { notes: "good dog" } });
  assert.deepEqual([g.sheet("pet-0001").hp, g.sheet("pet-0001").notes, g.sheet("pet-0001").companionOf], [7, "good dog", "hero-001"]);
  assert.equal(g.player("Player one", { type: "sheet", sheet: { ...open, notes: "older copy" } }).stale, true);
  assert.deepEqual([g.sheet("pet-0001").hp, g.sheet("pet-0001").role, g.sheet("pet-0001").companionOf], [7, "npc", "hero-001"]);
  g.dm({ type: "sheetHp", id: "mon-0001", mode: "damage", amount: 12 });
  g.dm({ type: "sheetPatch", id: "mon-0001", patch: { conditions: "prone" } });
  assert.deepEqual([g.sheet("mon-0001").hp, g.sheet("mon-0001").conditions, g.sheet("mon-0001").role], [18, "prone", "monster"]);
});

// ---------- revisions ----------
test("every change to a sheet gives it the next revision; a whole-sheet save from the current one is taken whole", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: hero("hero-001"), owner: "Player one" });
  assert.equal(g.sheet("hero-001").rev, 1, "a new sheet starts at 1");
  g.player("Player one", { type: "sheetPatch", id: "hero-001", patch: { notes: "a" } });
  g.dm({ type: "sheetHp", id: "hero-001", mode: "damage", amount: 1 });
  g.dm({ type: "levelUp" });
  g.player("Player one", { type: "sheetRest", id: "hero-001" });
  assert.equal(g.sheet("hero-001").rev, 5);
  // current: everything in it counts, hit points too
  const now = g.copy("hero-001");
  assert.equal(g.player("Player one", { type: "sheet", sheet: { ...now, hp: 3, temp: 2, conditions: "prone", notes: "b" } }), undefined, "nothing to tell the sender");
  assert.deepEqual([g.sheet("hero-001").hp, g.sheet("hero-001").temp, g.sheet("hero-001").conditions, g.sheet("hero-001").notes, g.sheet("hero-001").rev], [3, 2, "prone", "b", 6]);
  // a client that sends no revision at all (from before revisions) is taken as it always was
  const { rev, ...unnumbered } = now;
  assert.equal(g.player("Player one", { type: "sheet", sheet: { ...unnumbered, hp: 10 } }), undefined);
  assert.equal(g.sheet("hero-001").hp, 10);
  assert.equal(g.sheet("hero-001").rev, 7, "the sender cannot set the revision");
  g.player("Player one", { type: "sheet", sheet: { ...g.copy("hero-001"), rev: 500 } });
  assert.equal(g.sheet("hero-001").rev, 8);
});

test("a stale whole-sheet save keeps every play field of the server and saves the rest", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: hero("hero-001", { conditions: "", insp: false }), owner: "Player one" });
  const open = g.copy("hero-001");
  g.dm({ type: "sheetHp", id: "hero-001", mode: "damage", amount: 4 });
  g.dm({ type: "sheetPatch", id: "hero-001", patch: { temp: 6, conditions: "frightened", insp: true, "death.s": 2 } });
  const answer = g.player("Player one", { type: "sheet", sheet: { ...open, name: "Renamed", hp: 12, temp: 0, conditions: "", insp: false, death: { s: 0, f: 0 }, ac: 18 } });
  const s = g.copy("hero-001");
  assert.deepEqual([s.hp, s.temp, s.conditions, s.insp, s.death], [5, 6, "frightened", true, { s: 2, f: 0 }], "the server's play state");
  assert.deepEqual([s.name, s.ac, s.owner], ["Renamed", 18, "Player one"], "everything else from the save");
  assert.equal(answer.stale, true);
  assert.equal(answer.rev, s.rev);
  assert.equal(Sync.isStale(open.rev, s.rev), true);
  assert.deepEqual([Sync.isStale(undefined, 9), Sync.isStale(null, 9), Sync.isStale(9, 9), Sync.isStale(10, 9), Sync.isStale(1, undefined), Sync.isStale("x", 3)], [false, false, false, false, false, false]);
});

test("the DM's own damage tools move the revision too, so a sheet opened before them is known to be behind", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: hero("hero-001", { hp: 12 }), owner: "Player one" });
  const open = g.copy("hero-001");
  g.dm({ type: "encounterHP", map: "/hall", sheetId: "hero-001", mode: "damage", amount: 5 });
  assert.deepEqual([g.sheet("hero-001").hp, g.sheet("hero-001").rev], [7, open.rev + 1]);
  assert.equal(g.player("Player one", { type: "sheet", sheet: open }).stale, true);
  assert.equal(g.sheet("hero-001").hp, 7);
  const told = g.said.find(e => e.hpNote);
  assert.deepEqual(plain([told.to, told.text]), [["Player one"], "Test Hero: you take 5 damage (7 HP left)."]);
});

// ---------- built sheets ----------
test("a built sheet: patches go through the build, counters and overrides included, and play state survives a stale builder save", () => {
  const g = game();
  g.player("Player one", { type: "sheet", sheet: { id: "built-001", name: "Built", hp: 999, build: fighter() } });
  const first = g.copy("built-001");
  assert.deepEqual([first.hp, first.hpMax, first.ac, first.level], [12, 12, 19, 1]);
  // a typed Armor Class is an override; emptying the box gives the worked-out number back
  g.player("Player one", { type: "sheetPatch", id: "built-001", patch: { "override.ac": 21, notes: "n" } });
  assert.deepEqual([g.sheet("built-001").ac, plain(g.sheet("built-001").build.overrides), g.sheet("built-001").notes], [21, { ac: 21 }, "n"]);
  g.player("Player one", { type: "sheetPatch", id: "built-001", patch: { "override.ac": null } });
  assert.deepEqual([g.sheet("built-001").ac, "overrides" in g.sheet("built-001").build], [19, false]);
  // a flat number of a built sheet is worked out again: a patch cannot set it
  g.player("Player one", { type: "sheetPatch", id: "built-001", patch: { ac: 3, level: 9, cls: "Wizard" } });
  assert.deepEqual([g.sheet("built-001").ac, g.sheet("built-001").level, g.sheet("built-001").cls], [first.ac, 1, first.cls]);
  // counters: each one that moved is sent as its count, brought into range, 0 clears it
  const key = BuildSheet.trackers(BuildSheet.applyBuild({ build: BuildSheet.cleanBuild(fighter()) }, catalogs)).find(t => t.group === "feature").key;
  g.player("Player one", { type: "sheetPatch", id: "built-001", patch: { ["play.used." + key]: 5, "play.used.unknown": 2 } });
  assert.deepEqual(plain(g.sheet("built-001").play), { used: { [key]: 1 } });
  // the builder was opened here; then damage, then a counter spent on another screen; then the builder saves a level 2 build
  const opened = g.copy("built-001");
  g.dm({ type: "sheetHp", id: "built-001", mode: "damage", amount: 7 });
  g.player("Player one", { type: "sheetPatch", id: "built-001", patch: { conditions: "prone" } });
  const answer = g.player("Player one", { type: "sheet", sheet: { ...opened, hp: 999, build: BuildSheet.levelUp(opened.build), play: { used: {} } } });
  const s = g.copy("built-001");
  assert.deepEqual([s.level, s.hpMax, s.hp, s.conditions, s.play], [2, 20, 5, "prone", { used: { [key]: 1 } }], "the new level is in; hit points, conditions and counters are the server's");
  assert.equal(answer.stale, true);
  // the same save from the current revision may refill the hit points, as the builder does for a hero at full health
  g.player("Player one", { type: "sheet", sheet: { ...g.copy("built-001"), hp: 999 } });
  assert.equal(g.sheet("built-001").hp, 20);
  g.player("Player one", { type: "sheetPatch", id: "built-001", patch: { ["play.used." + key]: 0 } });
  assert.deepEqual(plain(g.sheet("built-001").play), { used: {} });
});

// ---------- the pure helpers ----------
test("patch paths: a form field's path, the patch built from a sheet, and the fields a hand-filled sheet ignores", () => {
  const legacy = hero("hero-001"), built = { ...hero("hero-002"), build: { overrides: { ac: 21 } }, play: { used: { "slot:1": 2 } } };
  assert.deepEqual(["name", "abil.str", "attacks.2.hit", "attacks.0.name", "ac", "hpMax", "skills.Stealth"].map(k => Sync.pathOf(k, legacy)), ["name", "abil.str", "attacks", "attacks", "ac", "hpMax", "skills.Stealth"]);
  assert.deepEqual(["ac", "hpMax", "speed", "abil.con", "hp", "notes"].map(k => Sync.pathOf(k, built)), ["override.ac", "override.hpMax", "override.speed", "override.abilities.con", "hp", "notes"]);
  assert.deepEqual(Sync.buildPatch(built, ["name", "saves.int", "skills.Arcana", "attacks", "override.ac", "override.speed", "play.used.slot:1", "play.used.pact", "role", "nonsense"]),
    { name: "Test Hero", "saves.int": false, "skills.Arcana": 0, attacks: built.attacks, "override.ac": 21, "override.speed": null, "play.used.slot:1": 2, "play.used.pact": 0, role: "" });
  // on a sheet without a build there is nothing for an override or a counter to change
  const out = Sync.applyPatch(legacy, { "override.ac": 20, "play.used.slot:1": 1, notes: "x" });
  assert.deepEqual([out.ac, "build" in out, "play" in out, out.notes], [16, false, false, "x"]);
  assert.equal(legacy.notes, "", "the sheet given is not changed");
  assert.deepEqual(Object.keys(Sync.OVERRIDE), ["ac", "hpMax", "speed", "abil.str", "abil.dex", "abil.con", "abil.int", "abil.wis", "abil.cha"]);
});

test("an open sheet takes in an update except the field being typed in and what is still on its way", () => {
  const server = hero("hero-001", { rev: 4, hp: 5, notes: "", conditions: "poisoned", owner: "Player one" });
  const local = hero("hero-001", { rev: 3, hp: 9, notes: "x", conditions: "", owner: "Player one" });
  // the cursor is in Notes; the DM took 4 hit points and set a condition
  const merged = Sync.mergeOpen(local, server, ["notes"]);
  assert.deepEqual([merged.notes, merged.hp, merged.conditions, merged.rev], ["x", 5, "poisoned", 4]);
  assert.notEqual(merged, server); assert.equal(server.notes, "", "neither sheet is changed");
  // what the form shows: every field but the one with the cursor
  const shown = Sync.fieldValues(merged, ["name", "hp", "notes", "conditions", "abil.str", "death.s"], ["notes"]);
  assert.deepEqual(shown, [{ k: "name", value: "Test Hero" }, { k: "hp", value: 5 }, { k: "conditions", value: "poisoned" }, { k: "abil.str", value: 15 }, { k: "death.s", value: 0 }]);
  // nothing kept: the server's sheet as it is
  assert.deepEqual(Sync.mergeOpen(local, server, []), server);
  // attack rows are one field: a row being typed in keeps all of this screen's rows
  const rows = Sync.mergeOpen({ ...local, attacks: [{ name: "Longsword", hit: 4, dmg: "1d8+2 slashing" }, { name: "Dag", hit: 0, dmg: "" }] }, server, [Sync.pathOf("attacks.1.name", local)]);
  assert.deepEqual(rows.attacks.map(a => a.name), ["Longsword", "Dag"]);
  // nested fields, a skill, an ability score
  const nested = Sync.mergeOpen({ ...local, abil: { ...local.abil, str: 18 }, skills: { Stealth: 2 }, death: { s: 1, f: 0 } }, server, ["abil.str", "skills.Stealth", "death.s"]);
  assert.deepEqual([nested.abil.str, nested.abil.dex, nested.skills, nested.death], [18, 13, { Athletics: 1, Stealth: 2 }, { s: 1, f: 0 }]);
});

test("an open built sheet keeps a typed override and a spent counter while the server catches up", () => {
  const server = { ...hero("built-001"), rev: 7, ac: 19, hp: 4, build: { advancement: [{ classId: "fighter" }] }, play: { used: { "slot:1": 1 } } };
  const local = { ...hero("built-001"), rev: 6, ac: 21, hp: 12, build: { advancement: [{ classId: "fighter" }], overrides: { ac: 21 } }, play: { used: { "slot:1": 1, "f:x:y": 1 } } };
  const merged = Sync.mergeOpen(local, server, ["override.ac", "play.used.f:x:y"]);
  assert.deepEqual([merged.ac, merged.build.overrides, merged.play, merged.hp], [21, { ac: 21 }, { used: { "slot:1": 1, "f:x:y": 1 } }, 4]);
  // and gives them up once they are no longer this screen's to keep
  const later = Sync.mergeOpen(local, server, []);
  assert.deepEqual([later.ac, "overrides" in later.build, later.play], [19, false, { used: { "slot:1": 1 } }]);
  // an emptied override box stays empty against an update that still has the number
  const cleared = Sync.mergeOpen({ ...local, build: { advancement: local.build.advancement } }, { ...server, build: { ...server.build, overrides: { ac: 21 } } }, ["override.ac"]);
  assert.equal("overrides" in cleared.build, false);
});

test("the form is drawn again only when its shape changes", () => {
  const a = hero("hero-001", { owner: "Player one" });
  const same = [{ hp: 1 }, { notes: "long" }, { conditions: "prone" }, { abil: { ...a.abil, str: 8 } }, { attacks: [{ name: "Other", hit: 9, dmg: "" }] }, { rev: 9 }];
  for (const change of same) assert.equal(Sync.structKey({ ...a, ...change }), Sync.structKey(a), JSON.stringify(change));
  const different = [{ attacks: [] }, { attacks: [...a.attacks, { name: "", hit: 0, dmg: "" }] }, { role: "npc" }, { owner: "Player two" }, { classes: [{ classId: "fighter", level: 1 }] },
    { build: { advancement: [] } }, { id: "hero-002" }, { companionOf: "hero-009" }];
  for (const change of different) assert.notEqual(Sync.structKey({ ...a, ...change }), Sync.structKey(a), JSON.stringify(change));
  const multi = { ...a, classes: [{ classId: "fighter", level: 1 }], cls: "Fighter 1" };
  assert.notEqual(Sync.structKey({ ...multi, level: 2 }), Sync.structKey(multi), "a sheet with a class list shows its level as text");
});

// ---------- the sheet screen, run against a stand-in page ----------
function page(sheets, who = { name: "Player one", role: "player" }) {
  const make = (k, value, type = "text") => ({ dataset: { k }, value: String(value ?? ""), type, checked: !!value, disabled: false });
  const fields = [];
  const element = () => ({ hidden: true, _html: "", value: "", textContent: "", className: "", dataset: {}, style: {}, handlers: {},
    addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
    querySelectorAll: () => [], querySelector: () => element(), appendChild() {}, contains: () => false });
  const elements = {}, timers = [], sent = [], toasts = [];
  const body = element();
  // the form's fields, read from the HTML the sheet draws, so the in-place update has something to write into
  Object.defineProperty(body, "innerHTML", { get() { return this._html; }, set(html) {
    this._html = html; fields.length = 0;
    for (const m of html.matchAll(/<input data-k="([^"]+)" type="(\w+)" value="([^"]*)"/g)) fields.push(make(m[1], m[3], m[2]));
    for (const m of html.matchAll(/<textarea data-k="([^"]+)"[^>]*>([^<]*)<\/textarea>/g)) fields.push(make(m[1], m[2], "textarea"));
  } });
  body.querySelectorAll = sel => (sel === "[data-k]" ? fields : []);
  body.contains = el => fields.includes(el);
  elements["#sheetBody"] = body;
  const ctx = vm.createContext({
    $: sel => elements[sel] || (elements[sel] = element()),
    document: { querySelectorAll: () => [], querySelector: () => null, createElement: element, activeElement: null },
    state: { map: "/hall", sheets, tokens: [] }, catalog: { maps: [{ url: "/hall", name: "Hall" }] },
    me: who, users: [], SheetRoles: Roles, SheetSync: Sync, isDM: () => who.role === "dm",
    esc: v => String(v ?? "").replace(/[&<>"]/g, c => "&#" + c.charCodeAt(0) + ";"),
    playing: () => null, localStorage: { getItem: () => null, setItem() {} },
    send: a => { sent.push(plain(a)); return Promise.resolve({ ok: true, status: 204 }); },
    toast: text => toasts.push(text), alertLog: text => toasts.push(text),
    structuredClone, console: { error() {} }, Promise,
    setTimeout: fn => timers.push(fn), clearTimeout: id => { if (id) timers[id - 1] = null; },
  });
  vm.runInContext(read("client/standard-sheet.js"), ctx); // the drawing of the sheet
  vm.runInContext(read("client/sheet.js"), ctx);
  const field = k => fields.find(f => f.dataset.k === k);
  return {
    ctx, body, sent, toasts, field,
    open: id => vm.runInContext("openSheet", ctx)(id),
    cur: () => vm.runInContext("cur", ctx),
    focus: k => { ctx.document.activeElement = k ? field(k) : null; elements["#sheet"].contains = el => !!el && fields.includes(el); },
    type(k, value) { const el = field(k); el.value = String(value); body.handlers.input.forEach(fn => fn({ target: el })); },
    click: target => Promise.all(body.handlers.click.map(fn => fn({ target: { dataset: {}, ...target } }))),
    update(list) { ctx.state.sheets = list; vm.runInContext("renderSheets()", ctx); }, // a state message from the server
    runTimers: () => { for (const fn of timers.splice(0)) if (fn) fn(); },
    settle: () => new Promise(r => setImmediate(r)),
  };
}

test("the sheet screen: the DM's damage shows while the player is in Notes, and the typed note sends only the note", async () => {
  const g = game();
  g.dm({ type: "sheet", sheet: hero("hero-001", { hp: 9 }), owner: "Player one" });
  const p = page([g.copy("hero-001")]);
  p.open("hero-001"); p.focus("notes"); // the player opens the sheet and clicks into Notes
  assert.equal(p.field("hp").value, "9");
  g.dm({ type: "sheetHp", id: "hero-001", mode: "damage", amount: 4 });
  p.update([g.copy("hero-001")]);
  assert.equal(p.cur().hp, 5, "the open sheet has the new hit points");
  assert.equal(p.field("hp").value, 5, "and so has the HP box, with the cursor still in Notes");
  p.type("notes", "x"); p.runTimers(); await p.settle();
  assert.deepEqual(p.sent, [{ type: "sheetPatch", id: "hero-001", patch: { notes: "x" } }], "one field is sent, not the sheet");
  for (const a of p.sent) g.player("Player one", a);
  assert.deepEqual([g.sheet("hero-001").hp, g.sheet("hero-001").notes], [5, "x"], "HP is still 5 on the server");
  assert.deepEqual(p.toasts, []);
});

test("the sheet screen: the field with the cursor keeps the typed text through an update; the others follow the server", async () => {
  const g = game();
  g.dm({ type: "sheet", sheet: hero("hero-001", { hp: 9, notes: "old", conditions: "" }), owner: "Player one" });
  const p = page([g.copy("hero-001")]);
  p.open("hero-001"); p.focus("notes"); p.type("notes", "half a sent");
  // before the note is sent, somebody else changes the note, the conditions and the name
  g.dm({ type: "sheetPatch", id: "hero-001", patch: { notes: "the DM's note", conditions: "prone", name: "Renamed" } });
  p.update([g.copy("hero-001")]);
  assert.deepEqual([p.cur().notes, p.cur().conditions, p.cur().name], ["half a sent", "prone", "Renamed"]);
  assert.deepEqual([p.field("notes").value, p.field("conditions").value, p.field("name").value], ["half a sent", "prone", "Renamed"]);
  // sent, and still unanswered when the next update arrives: it is not wiped
  p.runTimers();
  p.focus(null);
  g.dm({ type: "sheetHp", id: "hero-001", mode: "damage", amount: 1 });
  p.update([g.copy("hero-001")]);
  assert.equal(p.cur().notes, "half a sent", "a change on its way is kept");
  assert.equal(p.cur().hp, 8);
  await p.settle();
  for (const a of p.sent) g.player("Player one", a);
  p.update([g.copy("hero-001")]);
  assert.deepEqual([p.cur().notes, p.cur().hp, g.sheet("hero-001").notes], ["half a sent", 8, "half a sent"]);
});

test("the sheet screen: Damage and Heal send an amount, never hit points, and typing sends attack rows together", async () => {
  const g = game();
  g.dm({ type: "sheet", sheet: hero("hero-001", { hp: 8 }), owner: "Player one" });
  const p = page([g.copy("hero-001")]), q = page([g.copy("hero-001")]); // one player, two tabs
  for (const tab of [p, q]) { tab.open("hero-001"); tab.ctx.$("#hpAmt").value = "1"; await tab.click({ id: "hurt" }); }
  assert.deepEqual(p.sent, [{ type: "sheetHp", id: "hero-001", mode: "damage", amount: 1 }]);
  assert.deepEqual(q.sent, p.sent);
  assert.equal(p.cur().hp, 7, "the tab shows its own tap at once");
  for (const a of [...p.sent, ...q.sent]) g.player("Player one", a);
  assert.equal(g.sheet("hero-001").hp, 6, "both taps count");
  p.update([g.copy("hero-001")]);
  assert.equal(p.cur().hp, 6);
  p.sent.length = 0; p.ctx.$("#hpAmt").value = "2.4"; await p.click({ id: "heal" });
  assert.deepEqual(p.sent, [{ type: "sheetHp", id: "hero-001", mode: "heal", amount: 2 }]);
  p.sent.length = 0; p.type("attacks.0.hit", "6"); p.runTimers(); await p.settle();
  assert.deepEqual(p.sent, [{ type: "sheetPatch", id: "hero-001", patch: { attacks: [{ name: "Longsword", hit: 6, dmg: "1d8+2 slashing" }] } }]);
});

test("the sheet screen: the DM's assignment is sent as the assignment alone", async () => {
  const g = game();
  g.dm({ type: "sheet", sheet: hero("hero-001"), owner: "Player one" });
  const p = page([g.copy("hero-001")], { name: "DM", role: "dm" });
  p.open("hero-001");
  p.body.handlers.change.forEach(fn => fn({ target: { id: "shRole", value: "npc", dataset: {} } }));
  await p.settle();
  assert.deepEqual(p.sent, [{ type: "sheetPatch", id: "hero-001", patch: { role: "npc", companionOf: "" }, owner: "DM" }]);
  g.dm(p.sent[0]);
  assert.deepEqual([g.sheet("hero-001").role, g.sheet("hero-001").owner], ["npc", "DM"]);
});

test("the pages are wired for it: the helper is loaded before the sheet, and no screen sends a whole sheet for a play change", () => {
  const html = read("client/index.html"), sheetJs = read("client/sheet.js"), player = read("client/player.js"), builder = read("client/builder.js");
  assert.ok(html.indexOf('<script src="sheet-sync.js"></script>') > 0 && html.indexOf("sheet-sync.js") < html.indexOf('<script src="sheet.js">'));
  // the hero panel and the builder send a whole sheet only where a sheet is made, and for the guided builder's save
  const whole = src => [...src.matchAll(/type: "sheet", sheet\b/g)].length;
  assert.deepEqual([whole(player), whole(builder)], [1, 1], "the hero wizard, the builder's save");
  const flush = sheetJs.slice(sheetJs.indexOf("function flush()"), sheetJs.indexOf("async function sheetReply"));
  assert.match(flush, /send\(\{ type: "sheetPatch", id, patch \}\)/);
  assert.doesNotMatch(flush, /type: "sheet"/, "what was typed on a sheet is never sent as the whole sheet");
  assert.match(player, /send\(\{ type: "sheetHp", id: s\.id, mode, amount: n \}\)/);
  assert.match(player, /send\(\{ type: "sheetRest", id: s\.id \}\)/);
  assert.match(builder, /\["rev", \.\.\.SheetSync\.PLAY_FIELDS\]/, "the builder's save carries the revision and the play state this screen last received");
  assert.match(builder, /OVERRIDE = SheetSync\.OVERRIDE/);
});

// ---------- the running server ----------
test("the running server: sheets from an older save get a revision, and a stale whole-sheet save is answered with what was kept", async () => {
  const os = require("node:os"), { spawn } = require("node:child_process");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sheet-sync-"));
  fs.mkdirSync(path.join(root, "content")); fs.mkdirSync(path.join(root, "data"));
  // a game saved before revisions existed
  fs.writeFileSync(path.join(root, "data", "state.json"), JSON.stringify({ sheets: [{ ...hero("hero-old1"), owner: "Player one", room: null }] }));
  // the server takes a free port itself (PORT=0) and says which: a port found free beforehand could be taken before it opened it
  const child = spawn(process.execPath, [path.join(app, "server.js")], { env: { ...process.env, PORT: "0", CONTENT_DIR: path.join(root, "content"), DATA_DIR: path.join(root, "data"), BOOKS_DIR: path.join(root, "no-books") } });
  let out = ""; child.stdout.on("data", d => { out += d; }); child.stderr.on("data", d => { out += d; });
  try {
    for (const end = Date.now() + 20000; Date.now() < end && !/ on :\d+/.test(out);) await new Promise(r => setTimeout(r, 50));
    assert.match(out, / on :\d+/, "the server started: " + out);
    const base = "http://127.0.0.1:" + out.match(/ on :(\d+)/)[1];
    const sheetNow = async () => {
      const ac = new AbortController(), r = await fetch(base + "/api/events?role=player&name=Player%20one", { signal: ac.signal }), reader = r.body.getReader(); let text = "";
      while (!text.includes("\n\n")) { const { value, done } = await reader.read(); if (done) break; text += Buffer.from(value).toString("utf8"); }
      ac.abort();
      return JSON.parse(text.slice(text.indexOf("data: ") + 6, text.indexOf("\n\n"))).state.sheets.find(s => s.id === "hero-old1");
    };
    const post = async a => { const r = await fetch(base + "/api/action", { method: "POST", headers: await actionHeaders(base, a.role, a.who), body: JSON.stringify(a) }); return [r.status, r.headers.get("content-type"), await r.text()]; };
    const open = await sheetNow();
    assert.deepEqual([open.rev, open.hp], [1, 9], "players are sent the revision with the sheet");
    assert.deepEqual(await post({ type: "sheetHp", who: "DM", role: "dm", id: "hero-old1", mode: "damage", amount: 4 }), [204, null, ""]);
    assert.deepEqual(await post({ type: "sheetPatch", who: "Player one", id: "hero-old1", patch: { notes: "x" } }), [204, null, ""]);
    const [status, type, text] = await post({ type: "sheet", who: "Player one", sheet: { ...open, notes: "xy" } });
    assert.deepEqual([status, type, JSON.parse(text)], [200, "application/json", { stale: true, id: "hero-old1", rev: 4, kept: Sync.PLAY_FIELDS }]);
    const now = await sheetNow();
    assert.deepEqual([now.hp, now.notes, now.rev, now.owner], [5, "xy", 4, "Player one"]);
    assert.deepEqual(await post({ type: "sheet", who: "Player one", sheet: { ...now, hp: 6 } }), [204, null, ""], "a save from the current revision answers as it always did");
    const refused = await post({ type: "sheetPatch", who: "Player one", id: "hero-old1", patch: { owner: "Mallory" } });
    assert.deepEqual([refused[0], refused[1], said(refused[2])], [400, "application/json", "Unknown sheet field: owner"]);
    assert.equal((await post({ type: "sheetHp", who: "Player one", id: "hero-old1", mode: "damage", amount: 0 }))[0], 400);
    // many taps at once from several connections: every one counts
    await post({ type: "sheetPatch", who: "DM", role: "dm", id: "hero-old1", patch: { hp: 12 } });
    await Promise.all(Array.from({ length: 10 }, () => post({ type: "sheetHp", who: "Player one", id: "hero-old1", mode: "damage", amount: 1 })));
    assert.equal((await sheetNow()).hp, 2);
  } finally {
    await new Promise(r => { if (child.exitCode !== null) return r(); child.once("exit", r); child.kill(); });
    fs.rmSync(root, { recursive: true, force: true });
  }
});
