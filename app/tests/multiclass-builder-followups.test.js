// Run from repository root: node --test app/tests/multiclass-builder-followups.test.js
// Follow-ups to the multiclass hero builder, checked against the player panel's own code.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const src = fs.readFileSync(path.join(__dirname, "../client/player.js"), "utf8");
// the kit helpers sit between the kit table and the panel state; mod and sg come from the sheet script in the browser
const helpers = src.slice(src.indexOf("const KITS ="), src.indexOf("let mhSave"));
const load = names => vm.runInNewContext(
  "const mod = s => Math.floor((s - 10) / 2), sg = n => (n >= 0 ? '+' : '') + n;\n" + helpers +
  "\n({" + names.map(n => `${n}: typeof ${n} === "undefined" ? undefined : ${n}`).join(",") + "})");
const plain = v => JSON.parse(JSON.stringify(v));

test("a non-caster first class takes its spellcasting ability from the first caster class", () => {
  const { kitSheet, addCasterKit } = load(["kitSheet", "addCasterKit"]);
  assert.equal(typeof addCasterKit, "function");
  const base = plain(kitSheet("Hero", "Fighter"));
  const s = plain(addCasterKit(kitSheet("Hero", "Fighter"), [{ name: "Fighter", level: 1 }, { name: "Wizard", level: 1 }, { name: "Cleric", level: 1 }]));
  assert.equal(s.spellAbil, "int");
  // the first class's attacks stay first; the caster adds only its spell attack, worked out from the hero's own scores
  assert.deepEqual(s.attacks, [...base.attacks, { name: "Fire Bolt (spell)", hit: 1, dmg: "1d10 fire" }]);
  // nothing else moves: scores, saving throws, armour, hit points, hit dice, gear and notes are the first class's
  const rest = o => { const { spellAbil, attacks, ...r } = o; return r; };
  assert.deepEqual(rest(s), rest(base));
});

test("a caster without a spell attack in its kit adds the ability only", () => {
  const { kitSheet, addCasterKit } = load(["kitSheet", "addCasterKit"]);
  assert.equal(typeof addCasterKit, "function");
  const base = plain(kitSheet("Hero", "Rogue"));
  const s = plain(addCasterKit(kitSheet("Hero", "Rogue"), [{ name: "Rogue", level: 2 }, { name: "Barbarian", level: 1 }, { name: "Paladin", level: 1 }]));
  assert.equal(s.spellAbil, "cha");
  assert.deepEqual(s.attacks, base.attacks);
});

test("a caster first class and a hero with no caster class are left exactly as built", () => {
  const { kitSheet, addCasterKit } = load(["kitSheet", "addCasterKit"]);
  assert.equal(typeof addCasterKit, "function");
  const cleric = plain(kitSheet("Hero", "Cleric"));
  assert.deepEqual(plain(addCasterKit(kitSheet("Hero", "Cleric"), [{ name: "Cleric", level: 1 }, { name: "Wizard", level: 1 }])), cleric);
  const fighter = plain(kitSheet("Hero", "Fighter"));
  assert.deepEqual(plain(addCasterKit(kitSheet("Hero", "Fighter"), [{ name: "Fighter", level: 1 }, { name: "Rogue", level: 1 }])), fighter);
  assert.equal(fighter.spellAbil, "");
});

test("the hero builder applies the caster kit to the sheet it sends", () => {
  const go = src.slice(src.indexOf('if (t.id === "wzGo")'), src.indexOf("box.querySelector(\"#wzName\").select()"));
  assert.ok(go.indexOf("addCasterKit(s, chosen)") > 0 && go.indexOf("addCasterKit(s, chosen)") < go.indexOf("await send("));
});

// The server broadcasts the new sheet on the event stream and then answers the request; either can reach the browser first.
test("a new hero already delivered by the server update is not added a second time", () => {
  const { addSheetOnce } = load(["addSheetOnce"]);
  assert.equal(typeof addSheetOnce, "function");
  const local = { id: "cnew123", name: "Hero", owner: "Player" };
  const fromServer = { id: "cnew123", name: "Hero", owner: "Player", room: "/content/maps/a.png" };
  // update first, reply second: the server's copy stays and stays single
  const early = [{ id: "cold111", name: "Other" }, fromServer];
  assert.equal(addSheetOnce(early, local), early);
  assert.deepEqual(early.map(s => s.id), ["cold111", "cnew123"]);
  assert.equal(early[1], fromServer);
  // reply first, update second: the local copy fills in until the update replaces the list
  const late = [{ id: "cold111", name: "Other" }];
  addSheetOnce(late, local);
  assert.deepEqual(late.map(s => s.id), ["cold111", "cnew123"]);
  assert.equal(late[1], local);
});

test("the hero builder adds its new sheet through the id check, after the reply", () => {
  const go = src.slice(src.indexOf('if (t.id === "wzGo")'), src.indexOf("box.querySelector(\"#wzName\").select()"));
  const after = go.slice(go.indexOf("await send("));
  assert.match(after, /addSheetOnce\(state\.sheets = state\.sheets \|\| \[\], \{ \.\.\.s, owner: me\.name \}\)/);
  assert.doesNotMatch(after, /\.push\(/);
});
